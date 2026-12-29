import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CalendarDays, CalendarPlus, Clock, TrendingUp, Landmark, Briefcase } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils';
import { computeLeaveBalance, computeHolidayBalance } from '@/lib/leaveBalance';
import type { Tables } from '@/integrations/supabase/types';

export default function EmployeeDashboard() {
  const { user, profile } = useAuth();
  const { t, language } = useLanguage();
  const [requests, setRequests] = useState<Tables<'leave_requests'>[]>([]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('leave_requests')
      .select('*')
      .eq('employee_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => setRequests(data || []));
  }, [user]);

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const upcomingLeave = requests.find(
    (r) => r.status === 'approved' && new Date(r.start_date) >= new Date()
  );

  const approvedPaidDays = requests
    .filter((r) => r.status === 'approved' && r.type === 'paid_leave')
    .reduce((sum, r) => sum + Number(r.number_of_days), 0);

  const approvedHolidayDays = requests
    .filter((r) => r.status === 'approved' && r.type === 'public_holiday')
    .reduce((sum, r) => sum + Number(r.number_of_days), 0);

  const paidBalance = profile ? computeLeaveBalance(profile, approvedPaidDays) : 0;
  const holidayBalance = profile ? computeHolidayBalance(profile, approvedHolidayDays) : 0;

  return (
    <div className="space-y-6 md:space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          {t('dashboard')}
        </h1>
        <p className="text-muted-foreground">
          {profile?.first_name
            ? `${language === 'fr' ? 'Bonjour' : 'Hello'}, ${profile.first_name}!`
            : ''}
        </p>
      </div>

      {/* Phones: the main action within thumb reach (desktop keeps it in the sidebar) */}
      <Button asChild className="h-12 w-full gap-2 text-base sm:hidden">
        <Link to="/new-request">
          <CalendarPlus className="h-5 w-5" />
          {t('newRequest')}
        </Link>
      </Button>

      {/* Stats cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {/* Paid leave balance */}
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-2 p-3 pb-1 sm:items-center sm:p-6 sm:pb-2">
            <CardTitle className="text-xs font-medium leading-tight text-muted-foreground sm:text-sm">
              {t('paidLeave')}
            </CardTitle>
            <TrendingUp className="h-4 w-4 shrink-0 sm:h-5 sm:w-5 text-success" />
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
            <div className={`text-2xl sm:text-3xl font-bold ${paidBalance < 0 ? 'text-destructive' : 'text-foreground'}`}>{paidBalance.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground sm:text-sm">{t('daysRemaining')}</p>
            {profile?.monthly_accrual && (
              <p className="mt-1 text-xs text-muted-foreground sm:mt-2">
                +{Number(profile.monthly_accrual).toFixed(2)} {t('daysPerMonth')}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Public holiday balance */}
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-2 p-3 pb-1 sm:items-center sm:p-6 sm:pb-2">
            <CardTitle className="text-xs font-medium leading-tight text-muted-foreground sm:text-sm">
              {t('publicHoliday')}
            </CardTitle>
            <Landmark className="h-4 w-4 shrink-0 sm:h-5 sm:w-5 text-primary" />
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
            <div className={`text-2xl sm:text-3xl font-bold ${holidayBalance < 0 ? 'text-destructive' : 'text-foreground'}`}>{holidayBalance.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground sm:text-sm">{t('daysRemaining')}</p>
            {profile?.monthly_holiday_accrual && (
              <p className="mt-1 text-xs text-muted-foreground sm:mt-2">
                +{Number(profile.monthly_holiday_accrual).toFixed(2)} {t('daysPerMonth')}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Start date */}
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-2 p-3 pb-1 sm:items-center sm:p-6 sm:pb-2">
            <CardTitle className="text-xs font-medium leading-tight text-muted-foreground sm:text-sm">
              {t('hireDate')}
            </CardTitle>
            <Briefcase className="h-4 w-4 shrink-0 sm:h-5 sm:w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
            <div className="text-base font-semibold text-foreground sm:text-lg">
              {profile?.hire_date ? formatDate(profile.hire_date, language) : '—'}
            </div>
          </CardContent>
        </Card>

        {/* Pending requests */}
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-2 p-3 pb-1 sm:items-center sm:p-6 sm:pb-2">
            <CardTitle className="text-xs font-medium leading-tight text-muted-foreground sm:text-sm">
              {t('pendingRequests')}
            </CardTitle>
            <Clock className="h-4 w-4 shrink-0 sm:h-5 sm:w-5 text-warning" />
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
            <div className="text-2xl font-bold text-foreground sm:text-3xl">{pendingCount}</div>
            <p className="text-xs text-muted-foreground sm:text-sm">{t('awaitingApproval')}</p>
          </CardContent>
        </Card>
      </div>

      {/* Upcoming leave */}
      {upcomingLeave && (
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-2 p-3 pb-1 sm:items-center sm:p-6 sm:pb-2">
            <CardTitle className="text-xs font-medium leading-tight text-muted-foreground sm:text-sm">
              {t('upcomingLeave')}
            </CardTitle>
            <CalendarDays className="h-5 w-5 text-primary" />
          </CardHeader>
          <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
            <div className="text-lg font-semibold text-foreground">
              {formatDate(upcomingLeave.start_date, language)} → {formatDate(upcomingLeave.end_date, language)}
            </div>
            <p className="text-sm text-muted-foreground">
              {upcomingLeave.number_of_days} {t('days')}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Recent requests */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>{t('leaveHistory')}</CardTitle>
        </CardHeader>
        <CardContent>
          {requests.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center">{t('noRequests')}</p>
          ) : (
            <>
            <ul className="-mx-2 divide-y divide-border md:hidden">
              {requests.slice(0, 5).map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 px-2 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {formatDate(r.start_date, language)} → {formatDate(r.end_date, language)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.number_of_days} {t('days')} · {t(r.type === 'paid_leave' ? 'paidLeave' : r.type === 'public_holiday' ? 'publicHoliday' : r.type === 'sick_leave' ? 'sickLeave' : r.type === 'unpaid_leave' ? 'unpaidLeave' : 'other')}
                    </p>
                  </div>
                  <Badge className="shrink-0" variant={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'destructive' : (r.status as string) === 'cancelled' ? 'secondary' : 'warning'}>
                    {(r.status as string) === 'cancelled' ? (language === 'fr' ? 'Annulé' : 'Cancelled') : t(r.status)}
                  </Badge>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="px-3 py-3 text-left font-medium text-muted-foreground">{t('leaveDates')}</th>
                    <th className="px-3 py-3 text-left font-medium text-muted-foreground">{t('days')}</th>
                    <th className="px-3 py-3 text-left font-medium text-muted-foreground">{t('type')}</th>
                    <th className="px-3 py-3 text-left font-medium text-muted-foreground">{t('status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.slice(0, 5).map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className="px-3 py-3 text-foreground">
                        {formatDate(r.start_date, language)} → {formatDate(r.end_date, language)}
                      </td>
                      <td className="px-3 py-3 text-foreground">{r.number_of_days}</td>
                      <td className="px-3 py-3">
                        <span className="text-muted-foreground capitalize">
                          {t(r.type === 'paid_leave' ? 'paidLeave' : r.type === 'public_holiday' ? 'publicHoliday' : r.type === 'sick_leave' ? 'sickLeave' : r.type === 'unpaid_leave' ? 'unpaidLeave' : 'other')}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'destructive' : 'warning'}>
                          {t(r.status)}
                        </Badge>
                      </td>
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
