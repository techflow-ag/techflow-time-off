import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Switch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { CalendarIcon, AlertTriangle } from 'lucide-react';
import { calculateBusinessDays, cn, formatDate, toLocalDateString } from '@/lib/utils';
import { computeLeaveBalance, computeHolidayBalance } from '@/lib/leaveBalance';
import { useToast } from '@/hooks/use-toast';
import type { Database } from '@/integrations/supabase/types';

type LeaveType = Database['public']['Enums']['leave_type'];

export default function NewRequest() {
  const { user, profile } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [startDate, setStartDate] = useState<Date>();
  const [endDate, setEndDate] = useState<Date>();
  const [leaveType, setLeaveType] = useState<LeaveType>('paid_leave');
  const [reason, setReason] = useState('');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayPeriod, setHalfDayPeriod] = useState<'morning' | 'afternoon'>('morning');
  const [loading, setLoading] = useState(false);
  const [approvedPaidDays, setApprovedPaidDays] = useState(0);
  const [approvedHolidayDays, setApprovedHolidayDays] = useState(0);
  const [showNegativeWarning, setShowNegativeWarning] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('leave_requests')
      .select('number_of_days, type')
      .eq('employee_id', user.id)
      .eq('status', 'approved')
      .in('type', ['paid_leave', 'public_holiday'])
      .then(({ data }) => {
        const paid = (data || []).filter(r => r.type === 'paid_leave').reduce((sum, r) => sum + Number(r.number_of_days), 0);
        const holiday = (data || []).filter(r => r.type === 'public_holiday').reduce((sum, r) => sum + Number(r.number_of_days), 0);
        setApprovedPaidDays(paid);
        setApprovedHolidayDays(holiday);
      });
  }, [user]);

  const paidBalance = profile ? computeLeaveBalance(profile, approvedPaidDays) : 0;
  const holidayBalance = profile ? computeHolidayBalance(profile, approvedHolidayDays) : 0;
  const rawBusinessDays = startDate && endDate ? calculateBusinessDays(startDate, endDate) : 0;
  const isSingleDay = rawBusinessDays === 1;
  const effectiveDays = isHalfDay && isSingleDay ? 0.5 : rawBusinessDays;

  // Reset half-day when selecting a multi-day range
  useEffect(() => {
    if (!isSingleDay) setIsHalfDay(false);
  }, [isSingleDay]);

  const currentBalance = leaveType === 'paid_leave' ? paidBalance : leaveType === 'public_holiday' ? holidayBalance : null;
  const willBeNegative = currentBalance !== null && (currentBalance - effectiveDays) < 0;
  const newBalance = currentBalance !== null ? currentBalance - effectiveDays : null;

  const doSubmit = async () => {
    if (!user || !startDate || !endDate || effectiveDays <= 0) return;

    setLoading(true);
    const { error } = await supabase.from('leave_requests').insert({
      employee_id: user.id,
      start_date: toLocalDateString(startDate),
      end_date: toLocalDateString(endDate),
      number_of_days: effectiveDays,
      type: leaveType,
      reason: reason.trim() || null,
    });

    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      // Notify admins (fire-and-forget)
      const employeeName = profile ? `${profile.first_name} ${profile.last_name}`.trim() : 'Employee';
      supabase.functions.invoke('notify-leave-request', {
        body: {
          employeeName,
          leaveType,
          startDate: toLocalDateString(startDate!),
          endDate: toLocalDateString(endDate!),
          numberOfDays: effectiveDays,
          reason: reason.trim() || null,
        },
      }).catch(console.error);

      toast({
        title: language === 'fr' ? 'Demande soumise' : 'Request submitted',
        description: language === 'fr' ? 'Votre demande a été envoyée' : 'Your request has been sent for review',
      });
      navigate(profile ? '/my-leave' : '/dashboard');
    }
    setLoading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !startDate || !endDate || effectiveDays <= 0) return;

    if (willBeNegative) {
      setShowNegativeWarning(true);
      return;
    }

    doSubmit();
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-foreground">{t('newRequest')}</h1>

      {/* Negative balance warning dialog */}
      <AlertDialog open={showNegativeWarning} onOpenChange={setShowNegativeWarning}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-warning" />
              {language === 'fr' ? 'Solde négatif' : 'Negative Balance Warning'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {language === 'fr'
                ? `Cette demande rendra votre solde négatif (${newBalance?.toFixed(2)} jours). Votre solde sera rétabli au fur et à mesure de vos cumuls mensuels.`
                : `This request will make your balance negative (${newBalance?.toFixed(2)} days). Your balance will recover as you accrue leave in the coming months.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={doSubmit}>
              {language === 'fr' ? "J'ai compris" : 'I understand'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>{t('submitRequest')}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Date pickers: side by side, phones included */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="min-w-0 space-y-2">
                <Label>{t('startDate')}</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn('h-11 w-full justify-start px-3 text-left font-normal sm:h-10 sm:px-4', !startDate && 'text-muted-foreground')}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                      {startDate ? formatDate(startDate, language) : t('pickDate')}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto max-w-[calc(100vw-1rem)] p-0" align="start" collisionPadding={8}>
                    <Calendar
                      mode="single"
                      selected={startDate}
                      onSelect={(d) => {
                        setStartDate(d);
                        if (d && endDate && d > endDate) setEndDate(undefined);
                      }}
                      disabled={(date) => date.getDay() === 0 || date.getDay() === 6}
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="min-w-0 space-y-2">
                <Label>{t('endDate')}</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn('h-11 w-full justify-start px-3 text-left font-normal sm:h-10 sm:px-4', !endDate && 'text-muted-foreground')}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                      {endDate ? formatDate(endDate, language) : t('pickDate')}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto max-w-[calc(100vw-1rem)] p-0" align="start" collisionPadding={8}>
                    <Calendar
                      mode="single"
                      selected={endDate}
                      onSelect={setEndDate}
                      disabled={(date) =>
                        date.getDay() === 0 || date.getDay() === 6 || (startDate ? date < startDate : false)
                      }
                      initialFocus
                      className="pointer-events-auto"
                    />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Business days display */}
            {rawBusinessDays > 0 && (
              <div className="rounded-lg bg-muted p-4 text-center">
                <p className="text-sm text-muted-foreground">{t('businessDays')}</p>
                <p className="text-3xl font-bold text-foreground">{effectiveDays}</p>
              </div>
            )}

            {/* Half-day toggle (only for single day) */}
            {isSingleDay && (
              <div className="rounded-lg border border-border p-4 space-y-3">
                <div className="flex min-h-11 items-center justify-between sm:min-h-0">
                  <Label htmlFor="half-day-toggle" className="flex flex-1 cursor-pointer items-center self-stretch">
                    {t('halfDay')}
                  </Label>
                  <Switch
                    id="half-day-toggle"
                    checked={isHalfDay}
                    onCheckedChange={setIsHalfDay}
                  />
                </div>
                {isHalfDay && (
                  <RadioGroup
                    value={halfDayPeriod}
                    onValueChange={(v) => setHalfDayPeriod(v as 'morning' | 'afternoon')}
                    className="grid grid-cols-2 gap-2 sm:flex sm:gap-4"
                  >
                    <Label htmlFor="morning" className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border px-3 sm:min-h-0 sm:border-0 sm:px-0">
                      <RadioGroupItem value="morning" id="morning" />
                      {t('halfDayMorning')}
                    </Label>
                    <Label htmlFor="afternoon" className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border px-3 sm:min-h-0 sm:border-0 sm:px-0">
                      <RadioGroupItem value="afternoon" id="afternoon" />
                      {t('halfDayAfternoon')}
                    </Label>
                  </RadioGroup>
                )}
              </div>
            )}

            {/* Balance warning */}
            {willBeNegative && rawBusinessDays > 0 && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {language === 'fr'
                  ? `Attention : votre solde sera négatif (${newBalance?.toFixed(2)} jours)`
                  : `Warning: your balance will be negative (${newBalance?.toFixed(2)} days)`}
              </div>
            )}

            {/* Leave type */}
            <div className="space-y-2">
              <Label>{t('leaveType')}</Label>
              <Select value={leaveType} onValueChange={(v) => setLeaveType(v as LeaveType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="paid_leave">
                    {t('paidLeave')} — <span className={paidBalance < 0 ? 'text-destructive' : ''}>{paidBalance.toFixed(2)} {t('daysRemaining')}</span>
                  </SelectItem>
                  <SelectItem value="public_holiday">
                    {t('publicHoliday')} — <span className={holidayBalance < 0 ? 'text-destructive' : ''}>{holidayBalance.toFixed(2)} {t('daysRemaining')}</span>
                  </SelectItem>
                  <SelectItem value="sick_leave">{t('sickLeave')}</SelectItem>
                  <SelectItem value="unpaid_leave">{t('unpaidLeave')}</SelectItem>
                  <SelectItem value="other">{t('other')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Reason */}
            <div className="space-y-2">
              <Label>{t('reason')}</Label>
              <Textarea
                placeholder={t('reasonPlaceholder')}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
              />
            </div>

            <Button type="submit" className="h-11 w-full sm:h-10" disabled={loading || !startDate || !endDate || effectiveDays <= 0}>
              {loading ? '...' : t('submitRequest')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
