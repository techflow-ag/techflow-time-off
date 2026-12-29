import { useEffect, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn, toLocalDateString } from '@/lib/utils';
import type { Tables } from '@/integrations/supabase/types';

type LeaveWithProfile = Tables<'leave_requests'> & {
  profiles: Tables<'profiles'> | null;
};

const COLORS = [
  'bg-primary/20 text-primary',
  'bg-success/20 text-success',
  'bg-warning/20 text-warning',
  'bg-destructive/20 text-destructive',
  'bg-secondary/20 text-secondary',
  'bg-blue-500/20 text-blue-600',
  'bg-pink-500/20 text-pink-600',
  'bg-teal-500/20 text-teal-600',
  'bg-orange-500/20 text-orange-600',
  'bg-violet-500/20 text-violet-600',
];

// Solid version of each colour, same order, for the mobile dots (written out so Tailwind keeps them)
const DOTS = [
  'bg-primary',
  'bg-success',
  'bg-warning',
  'bg-destructive',
  'bg-secondary',
  'bg-blue-500',
  'bg-pink-500',
  'bg-teal-500',
  'bg-orange-500',
  'bg-violet-500',
];

const addDays = (date: string, by: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return toLocalDateString(new Date(y, m - 1, d + by));
};
const weekday = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
};
/** First working day after the last day of leave (weekends skipped). */
const returnDate = (endDate: string) => {
  let d = addDays(endDate, 1);
  while (weekday(d) === 0 || weekday(d) === 6) d = addDays(d, 1);
  return d;
};

export default function TeamCalendarPage() {
  const { t, language } = useLanguage();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [leaves, setLeaves] = useState<LeaveWithProfile[]>([]);
  const [allEmployees, setAllEmployees] = useState<Tables<'profiles'>[]>([]);
  const [selectedEmployees, setSelectedEmployees] = useState<Set<string>>(new Set());
  const [weekLeaves, setWeekLeaves] = useState<LeaveWithProfile[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);
  const todayStr = toLocalDateString(new Date());
  const [selectedDay, setSelectedDay] = useState<string>(todayStr);

  // Fetch all active employees once
  useEffect(() => {
    supabase
      .from('profiles')
      .select('*')
      .eq('is_active', true)
      .order('first_name')
      .then(({ data }) => {
        const employees = data || [];
        setAllEmployees(employees);
        setSelectedEmployees(new Set(employees.map((e) => e.id)));
      });
  }, []);

  // Fetch approved leaves for today and the next 6 days (mobile "Today" and "This week")
  useEffect(() => {
    supabase
      .from('leave_requests')
      .select('*, profiles!leave_requests_employee_id_fkey(*)')
      .eq('status', 'approved')
      .lte('start_date', addDays(todayStr, 6))
      .gte('end_date', todayStr)
      .then(({ data }) => setWeekLeaves((data as LeaveWithProfile[]) || []));
  }, [todayStr]);

  // Fetch leaves for current month
  useEffect(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = toLocalDateString(new Date(year, month, 1));
    const lastDay = toLocalDateString(new Date(year, month + 1, 0));

    supabase
      .from('leave_requests')
      .select('*, profiles!leave_requests_employee_id_fkey(*)')
      .eq('status', 'approved')
      .lte('start_date', lastDay)
      .gte('end_date', firstDay)
      .then(({ data }) => setLeaves((data as LeaveWithProfile[]) || []));
  }, [currentMonth]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay();

  const monthName = currentMonth.toLocaleDateString(language === 'fr' ? 'fr-FR' : 'en-US', {
    month: 'long',
    year: 'numeric',
  });

  const dayNames = language === 'fr'
    ? ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const calendarDays: (number | null)[] = [];
  const adjustedFirstDay = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;
  for (let i = 0; i < adjustedFirstDay; i++) calendarDays.push(null);
  for (let i = 1; i <= daysInMonth; i++) calendarDays.push(i);

  // Assign a stable color to every employee (not just those with leaves)
  const employeeColorMap = new Map<string, string>();
  const employeeDotMap = new Map<string, string>();
  allEmployees.forEach((emp, idx) => {
    employeeColorMap.set(emp.id, COLORS[idx % COLORS.length]);
    employeeDotMap.set(emp.id, DOTS[idx % DOTS.length]);
  });

  const allSelected = selectedEmployees.size === allEmployees.length;

  const toggleEmployee = (id: string) => {
    setSelectedEmployees((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelectedEmployees(new Set());
    } else {
      setSelectedEmployees(new Set(allEmployees.map((e) => e.id)));
    }
  };

  const today = new Date();
  const isToday = (day: number) =>
    day === today.getDate() && month === today.getMonth() && year === today.getFullYear();

  const getLeavesForDay = (day: number) => {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return leaves.filter(
      (l) => l.start_date <= dateStr && l.end_date >= dateStr && selectedEmployees.has(l.employee_id)
    );
  };

  const fr = language === 'fr';
  const locale = fr ? 'fr-FR' : 'en-US';
  const dateStrOf = (day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const fmt = (date: string, opts: Intl.DateTimeFormatOptions) => {
    const [y, m, d] = date.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(locale, opts);
  };
  const typeLabel = (type: string) =>
    t(type === 'paid_leave' ? 'paidLeave' : type === 'public_holiday' ? 'publicHoliday' : type === 'sick_leave' ? 'sickLeave' : type === 'unpaid_leave' ? 'unpaidLeave' : 'other');
  const fullName = (l: LeaveWithProfile) => `${l.profiles?.first_name ?? ''} ${l.profiles?.last_name ?? ''}`.trim();
  const sortByName = (a: LeaveWithProfile, b: LeaveWithProfile) => fullName(a).localeCompare(fullName(b));
  const onDay = (list: LeaveWithProfile[], date: string) =>
    list.filter((l) => l.start_date <= date && l.end_date >= date && selectedEmployees.has(l.employee_id)).sort(sortByName);
  const dotColor = (id: string) => employeeDotMap.get(id) || 'bg-muted-foreground';

  /** One line per absent person: colour, full name, leave type and day of return. */
  const PersonRow = ({ l }: { l: LeaveWithProfile }) => (
    <li className="flex items-center gap-3 py-2">
      <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', dotColor(l.employee_id))} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-foreground">{fullName(l)}</div>
        <div className="text-xs text-muted-foreground">
          {typeLabel(l.type)} · {fr ? 'de retour le' : 'back on'} {fmt(returnDate(l.end_date), { weekday: 'short', day: 'numeric', month: 'short' })}
        </div>
      </div>
    </li>
  );

  const todayList = onDay(weekLeaves, todayStr);
  // Coming up this week: leaves that start after today, each person once with their dates
  const upcoming = weekLeaves
    .filter((l) => l.start_date > todayStr && selectedEmployees.has(l.employee_id))
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || sortByName(a, b));
  const range = (l: LeaveWithProfile) => {
    const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
    return l.start_date === l.end_date ? fmt(l.start_date, opts) : `${fmt(l.start_date, opts)} → ${fmt(l.end_date, opts)}`;
  };
  const selectedInMonth = selectedDay.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`);
  const selectedList = selectedInMonth ? onDay(leaves, selectedDay) : [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">{t('teamVacationCalendar')}</h1>

      {/* Mobile: who is away today and this week, names in full */}
      <div className="space-y-4 md:hidden">
        <Card className="shadow-sm">
          <CardHeader className="pb-1">
            <CardTitle className="text-base">
              {fr ? "Absents aujourd'hui" : 'Away today'}
              <span className="ml-2 inline-block text-sm font-normal text-muted-foreground first-letter:uppercase">{fmt(todayStr, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            {todayList.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">{fr ? "Toute l'équipe est là." : 'Everyone is in.'}</p>
            ) : (
              <ul className="divide-y divide-border">{todayList.map((l) => <PersonRow key={l.id} l={l} />)}</ul>
            )}
          </CardContent>
        </Card>
        {upcoming.length > 0 && (
          <Card className="shadow-sm">
            <CardHeader className="pb-1">
              <CardTitle className="text-base">{fr ? 'Prochains jours' : 'Coming up'}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <ul className="divide-y divide-border">
                {upcoming.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-2">
                    <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', dotColor(l.employee_id))} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-foreground">{fullName(l)}</div>
                      <div className="text-xs text-muted-foreground">{typeLabel(l.type)} · {range(l)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Employee filter */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3">
          <button
            type="button"
            className="-my-3 flex w-full items-center justify-between py-3 text-left md:pointer-events-none md:my-0 md:py-0"
            onClick={() => setFilterOpen((o) => !o)}
            aria-expanded={filterOpen}
          >
            <CardTitle className="text-sm font-medium">
              {language === 'fr' ? 'Filtrer par employé' : 'Filter by employee'}
              <span className="ml-1 font-normal text-muted-foreground md:hidden">({selectedEmployees.size}/{allEmployees.length})</span>
            </CardTitle>
            <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform md:hidden', filterOpen && 'rotate-180')} />
          </button>
        </CardHeader>
        <CardContent className={cn(!filterOpen && 'hidden md:block')}>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {/* Select all */}
            <div className="flex items-center space-x-2">
              <Checkbox
                id="select-all"
                checked={allSelected}
                onCheckedChange={toggleAll}
              />
              <Label htmlFor="select-all" className="cursor-pointer text-sm font-medium">
                {language === 'fr' ? 'Toute l\'équipe' : 'Entire team'}
              </Label>
            </div>

            <div className="w-px bg-border h-5 self-center" />

            {allEmployees.map((emp) => {
              const color = employeeColorMap.get(emp.id) || '';
              return (
                <div key={emp.id} className="flex items-center space-x-2">
                  <Checkbox
                    id={`emp-${emp.id}`}
                    checked={selectedEmployees.has(emp.id)}
                    onCheckedChange={() => toggleEmployee(emp.id)}
                  />
                  <Label htmlFor={`emp-${emp.id}`} className="cursor-pointer text-sm flex items-center gap-1.5">
                    <span className={`inline-block h-2.5 w-2.5 rounded-sm ${color.split(' ')[0]}`} />
                    {emp.first_name} {emp.last_name}
                  </Label>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex items-center justify-between">
            <Button variant="ghost" size="icon" className="h-11 w-11 md:h-10 md:w-10" aria-label={language === 'fr' ? 'Mois précédent' : 'Previous month'} onClick={() => setCurrentMonth(new Date(year, month - 1))}>
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <CardTitle className="capitalize">{monthName}</CardTitle>
            <Button variant="ghost" size="icon" className="h-11 w-11 md:h-10 md:w-10" aria-label={language === 'fr' ? 'Mois suivant' : 'Next month'} onClick={() => setCurrentMonth(new Date(year, month + 1))}>
              <ChevronRight className="h-5 w-5" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-px">
            {dayNames.map((d) => (
              <div key={d} className="p-2 text-center text-xs font-medium text-muted-foreground">
                {d}
              </div>
            ))}
            {calendarDays.map((day, idx) => {
              const dayLeaves = day ? getLeavesForDay(day) : [];
              const isWeekend = idx % 7 >= 5;
              const isSelected = !!day && dateStrOf(day) === selectedDay;
              return (
                <div
                  key={idx}
                  role={day ? 'button' : undefined}
                  tabIndex={day ? 0 : undefined}
                  onClick={day ? () => setSelectedDay(dateStrOf(day)) : undefined}
                  className={cn(
                    'min-h-[52px] rounded-md border p-1 text-sm md:min-h-[80px]',
                    day && isToday(day)
                      ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                      : isWeekend ? 'border-border bg-muted/50' : 'border-border bg-card',
                    isSelected && 'max-md:ring-2 max-md:ring-primary',
                    day && 'max-md:cursor-pointer',
                  )}
                >
                  {day && (
                    <>
                      <span className={`text-xs font-medium ${isToday(day) ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{day}</span>
                      {/* Mobile: one dot per person, "+n" beyond four */}
                      {dayLeaves.length > 0 && (
                        <div className="mt-1 flex flex-wrap items-center gap-0.5 md:hidden">
                          {dayLeaves.slice(0, 4).map((l) => (
                            <span key={l.id} className={cn('h-2 w-2 rounded-full', dotColor(l.employee_id))} />
                          ))}
                          {dayLeaves.length > 4 && <span className="text-[9px] font-medium leading-none text-muted-foreground">+{dayLeaves.length - 4}</span>}
                        </div>
                      )}
                      <div className="mt-1 hidden space-y-0.5 md:block">
                        {dayLeaves.map((l) => (
                          <div
                            key={l.id}
                            className={`truncate rounded px-1 py-0.5 text-[10px] font-medium ${employeeColorMap.get(l.employee_id) || ''}`}
                          >
                            {l.profiles?.first_name} {l.profiles?.last_name?.charAt(0)}.
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Mobile: full list for the tapped day */}
          {selectedInMonth && (
            <div className="mt-4 rounded-md border border-border p-3 md:hidden">
              <div className="text-sm font-medium text-foreground first-letter:uppercase">{fmt(selectedDay, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
              {selectedList.length === 0 ? (
                <p className="pt-1 text-sm text-muted-foreground">{fr ? 'Personne en congé.' : 'Nobody on leave.'}</p>
              ) : (
                <ul className="divide-y divide-border">{selectedList.map((l) => <PersonRow key={l.id} l={l} />)}</ul>
              )}
            </div>
          )}

          {/* Legend — all employees, desktop only (mobile writes names in full) */}
          {allEmployees.length > 0 && (
            <div className="mt-4 hidden flex-wrap gap-3 md:flex">
              {allEmployees
                .filter((emp) => selectedEmployees.has(emp.id))
                .map((emp) => {
                  const color = employeeColorMap.get(emp.id) || '';
                  return (
                    <div key={emp.id} className="flex items-center gap-1.5 text-xs">
                      <span className={`inline-block h-3 w-3 rounded ${color.split(' ')[0]}`} />
                      {emp.first_name} {emp.last_name}
                    </div>
                  );
                })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
