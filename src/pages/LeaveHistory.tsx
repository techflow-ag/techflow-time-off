import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { XCircle } from 'lucide-react';
import { formatDate } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import type { Tables } from '@/integrations/supabase/types';

export default function LeaveHistory() {
  const { user, role } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [requests, setRequests] = useState<(Tables<'leave_requests'> & { profiles?: Tables<'profiles'> | null })[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [cancelTarget, setCancelTarget] = useState<Tables<'leave_requests'> | null>(null);

  const isAdmin = role === 'admin';

  const fetchRequests = () => {
    if (!user) return;
    const query = isAdmin
      ? supabase.from('leave_requests').select('*, profiles!leave_requests_employee_id_fkey(*)')
      : supabase.from('leave_requests').select('*').eq('employee_id', user.id);

    query.order('created_at', { ascending: false }).then(({ data }) => setRequests(data || []));
  };

  useEffect(() => {
    fetchRequests();
  }, [user, isAdmin]);

  const handleCancelRequest = async () => {
    if (!cancelTarget) return;
    const { error } = await supabase
      .from('leave_requests')
      .update({ status: 'cancelled' })
      .eq('id', cancelTarget.id);

    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({
        title: language === 'fr' ? 'Demande annulée' : 'Request cancelled',
        description: language === 'fr' ? 'Votre demande a été annulée' : 'Your request has been cancelled',
      });
      fetchRequests();
    }
    setCancelTarget(null);
  };

  const filtered = statusFilter === 'all' ? requests : requests.filter((r) => r.status === statusFilter);

  return (
    <div className="space-y-6">
      {/* Cancel confirmation dialog */}
      <AlertDialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {language === 'fr' ? 'Annuler cette demande ?' : 'Cancel this request?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {language === 'fr'
                ? `Votre demande de ${cancelTarget?.number_of_days} jour(s) sera annulée et votre solde sera rétabli.`
                : `Your request for ${cancelTarget?.number_of_days} day(s) will be cancelled and your balance will be restored.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancelRequest} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {language === 'fr' ? 'Confirmer l\'annulation' : 'Confirm cancellation'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-2xl font-bold text-foreground">
          {isAdmin ? t('leaveRequests') : t('myLeave')}
        </h1>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder={t('filterByStatus')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('all')}</SelectItem>
            <SelectItem value="pending">{t('pending')}</SelectItem>
            <SelectItem value="approved">{t('approved')}</SelectItem>
            <SelectItem value="rejected">{t('rejected')}</SelectItem>
            <SelectItem value="cancelled">{language === 'fr' ? 'Annulé' : 'Cancelled'}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="shadow-sm">
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <p className="text-muted-foreground py-12 text-center">{t('noRequests')}</p>
          ) : (
            <>
            {/* Phones: one card per request instead of a 7-column table */}
            <ul className="divide-y divide-border md:hidden">
              {filtered.map((r) => (
                <li key={r.id} className="space-y-1.5 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {isAdmin && (
                        <p className="break-words font-medium text-foreground">
                          {r.profiles?.first_name} {r.profiles?.last_name}
                        </p>
                      )}
                      <p className={isAdmin ? 'text-sm text-foreground' : 'font-medium text-foreground'}>
                        {formatDate(r.start_date, language)} → {formatDate(r.end_date, language)}
                      </p>
                    </div>
                    <Badge className="shrink-0" variant={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'destructive' : (r.status as string) === 'cancelled' ? 'secondary' : 'warning'}>
                      {(r.status as string) === 'cancelled' ? (language === 'fr' ? 'Annulé' : 'Cancelled') : t(r.status)}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {r.number_of_days} {t('days')} · {t(r.type === 'paid_leave' ? 'paidLeave' : r.type === 'public_holiday' ? 'publicHoliday' : r.type === 'sick_leave' ? 'sickLeave' : r.type === 'unpaid_leave' ? 'unpaidLeave' : 'other')}
                  </p>
                  {r.admin_comment && (
                    <p className="rounded-md bg-muted/60 px-2 py-1.5 text-xs text-muted-foreground break-words">{r.admin_comment}</p>
                  )}
                  <div className={`flex items-center justify-between gap-3 ${!isAdmin && r.status === 'pending' ? 'min-h-11' : ''}`}>
                    <p className="text-xs text-muted-foreground">
                      {t('requestDate')} : {formatDate(r.created_at, language)}
                    </p>
                    {!isAdmin && r.status === 'pending' && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-11 shrink-0 px-4 text-destructive hover:text-destructive"
                        onClick={() => setCancelTarget(r)}
                      >
                        <XCircle className="h-4 w-4 mr-1" />
                        {t('cancel')}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    {isAdmin && <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('employee')}</th>}
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('requestDate')}</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('leaveDates')}</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('days')}</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('type')}</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('status')}</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('adminComment')}</th>
                    {!isAdmin && <th className="px-4 py-3 text-left font-medium text-muted-foreground"></th>}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                      {isAdmin && (
                        <td className="px-4 py-3 text-foreground font-medium">
                          {r.profiles?.first_name} {r.profiles?.last_name}
                        </td>
                      )}
                      <td className="px-4 py-3 text-muted-foreground">{formatDate(r.created_at, language)}</td>
                      <td className="px-4 py-3 text-foreground">
                        {formatDate(r.start_date, language)} → {formatDate(r.end_date, language)}
                      </td>
                      <td className="px-4 py-3 text-foreground">{r.number_of_days}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {t(r.type === 'paid_leave' ? 'paidLeave' : r.type === 'public_holiday' ? 'publicHoliday' : r.type === 'sick_leave' ? 'sickLeave' : r.type === 'unpaid_leave' ? 'unpaidLeave' : 'other')}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'destructive' : (r.status as string) === 'cancelled' ? 'secondary' : 'warning'}>
                          {(r.status as string) === 'cancelled' ? (language === 'fr' ? 'Annulé' : 'Cancelled') : t(r.status)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{r.admin_comment || '—'}</td>
                      {!isAdmin && (
                        <td className="px-4 py-3">
                          {r.status === 'pending' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setCancelTarget(r)}
                            >
                              <XCircle className="h-4 w-4 mr-1" />
                              {t('cancel')}
                            </Button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
