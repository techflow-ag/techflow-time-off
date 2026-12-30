import { useEffect, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from '@/components/ui/table';
import { UserPlus, Pencil, Trash2, KeyRound, Copy, Check } from 'lucide-react';
import { formatDate } from '@/lib/utils';
import { computeLeaveBalance, computeHolidayBalance, computeAccruedPaid, computeAccruedHoliday } from '@/lib/leaveBalance';
import { useToast } from '@/hooks/use-toast';
import type { Tables } from '@/integrations/supabase/types';

type ApprovedLeave = {
  id: string;
  type: string;
  start_date: string;
  end_date: string;
  number_of_days: number;
};

export default function EmployeeManagement() {
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const [profiles, setProfiles] = useState<Tables<'profiles'>[]>([]);
  const [approvedPaidMap, setApprovedPaidMap] = useState<Record<string, number>>({});
  const [approvedHolidayMap, setApprovedHolidayMap] = useState<Record<string, number>>({});
  const [totalLeaveTaken, setTotalLeaveTaken] = useState<Record<string, number>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<Tables<'profiles'> | null>(null);
  const [editForm, setEditForm] = useState({ email: '', hireDate: '', departureDate: '', monthlyAccrual: '1.5', monthlyHolidayAccrual: '1.08' });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Tables<'profiles'> | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<Tables<'profiles'> | null>(null);
  const [deactivateDate, setDeactivateDate] = useState('');
  const [deactivating, setDeactivating] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [tempPasswordDialogOpen, setTempPasswordDialogOpen] = useState(false);
  const [detailProfile, setDetailProfile] = useState<Tables<'profiles'> | null>(null);
  const [detailLeaves, setDetailLeaves] = useState<ApprovedLeave[]>([]);
  const [detailOpen, setDetailOpen] = useState(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    hireDate: '',
    initialBalance: '0',
  });
  const [inviting, setInviting] = useState(false);

  const openDetail = async (profile: Tables<'profiles'>) => {
    setDetailProfile(profile);
    setDetailOpen(true);
    const { data } = await supabase
      .from('leave_requests')
      .select('id, type, start_date, end_date, number_of_days')
      .eq('employee_id', profile.id)
      .eq('status', 'approved')
      .order('start_date', { ascending: false });
    setDetailLeaves((data as ApprovedLeave[]) || []);
  };

  const fetchProfiles = async () => {
    const [profRes, leaveRes] = await Promise.all([
      // Active employees first, deactivated ones at the bottom; newest first within each group
      supabase
        .from('profiles')
        .select('*')
        .order('is_active', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('leave_requests').select('employee_id, number_of_days, type, status'),
    ]);
    setProfiles(profRes.data || []);
    
    const paidMap: Record<string, number> = {};
    const holidayMap: Record<string, number> = {};
    const totalMap: Record<string, number> = {};
    (leaveRes.data || []).forEach((r) => {
      if (r.status === 'approved') {
        if (r.type === 'paid_leave') {
          paidMap[r.employee_id] = (paidMap[r.employee_id] || 0) + Number(r.number_of_days);
        }
        if (r.type === 'public_holiday') {
          holidayMap[r.employee_id] = (holidayMap[r.employee_id] || 0) + Number(r.number_of_days);
        }
        totalMap[r.employee_id] = (totalMap[r.employee_id] || 0) + Number(r.number_of_days);
      }
    });
    setApprovedPaidMap(paidMap);
    setApprovedHolidayMap(holidayMap);
    setTotalLeaveTaken(totalMap);
  };

  useEffect(() => {
    fetchProfiles();
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.email.trim() || !form.firstName.trim() || !form.lastName.trim()) return;
    setInviting(true);

    const { data, error } = await supabase.functions.invoke('invite-employee', {
      body: {
        email: form.email.trim(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        hireDate: form.hireDate || null,
        initialBalance: 0,
      },
    });

    if (error || data?.error) {
      toast({ title: 'Error', description: data?.error || error?.message, variant: 'destructive' });
    } else {
      toast({
        title: language === 'fr' ? 'Employé ajouté' : 'Employee added',
        description: language === 'fr' ? 'Invitation envoyée par email' : 'Invitation email sent',
      });
      setDialogOpen(false);
      setForm({ firstName: '', lastName: '', email: '', hireDate: '', initialBalance: '0' });
      fetchProfiles();
    }
    setInviting(false);
  };

  const openEdit = (profile: Tables<'profiles'>) => {
    setEditingProfile(profile);
    setEditForm({
      email: profile.email,
      hireDate: profile.hire_date || '',
      departureDate: profile.departure_date || '',
      monthlyAccrual: String(profile.monthly_accrual ?? 1.5),
      monthlyHolidayAccrual: String(profile.monthly_holiday_accrual ?? 1.08),
    });
    setEditDialogOpen(true);
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProfile) return;
    setSaving(true);

    const { data, error } = await supabase.functions.invoke('update-employee', {
      body: {
        userId: editingProfile.id,
        email: editForm.email.trim(),
        hireDate: editForm.hireDate || null,
        departureDate: editForm.departureDate || null,
        monthlyAccrual: parseFloat(editForm.monthlyAccrual) || 1.5,
        monthlyHolidayAccrual: parseFloat(editForm.monthlyHolidayAccrual) || 1.08,
      },
    });

    if (error || data?.error) {
      toast({ title: 'Error', description: data?.error || error?.message, variant: 'destructive' });
    } else {
      toast({ title: language === 'fr' ? 'Employé modifié' : 'Employee updated' });
      setEditDialogOpen(false);
      fetchProfiles();
    }
    setSaving(false);
  };

  const handleResetPassword = async () => {
    if (!editingProfile) return;
    setResettingPassword(true);
    const { data, error } = await supabase.functions.invoke('update-employee', {
      body: { userId: editingProfile.id, action: 'resetPassword' },
    });
    if (error || data?.error) {
      toast({ title: 'Error', description: data?.error || error?.message, variant: 'destructive' });
    } else if (data?.tempPassword) {
      setTempPassword(data.tempPassword);
      setEditDialogOpen(false);
      setTempPasswordDialogOpen(true);
    }
    setResettingPassword(false);
  };

  const toggleActive = async (profile: Tables<'profiles'>) => {
    if (profile.is_active) {
      // Deactivation requires a departure date — open the confirmation dialog
      setDeactivateDate(profile.departure_date || '');
      setDeactivateTarget(profile);
      return;
    }

    // Reactivation: lifts the auth ban and clears the departure date (server-side)
    const { data, error } = await supabase.functions.invoke('update-employee', {
      body: { userId: profile.id, action: 'setActive', active: true },
    });
    if (error || data?.error) {
      toast({ title: 'Error', description: data?.error || error?.message, variant: 'destructive' });
    } else {
      toast({
        title: language === 'fr' ? 'Employé réactivé' : 'Employee reactivated',
        description: language === 'fr' ? 'La date de départ a été effacée, les compteurs reprennent.' : 'Departure date cleared, accrual resumes.',
      });
    }
    fetchProfiles();
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget || !deactivateDate) return;
    setDeactivating(true);

    // Save the departure date first (freezes the counters), then deactivate + ban
    const { data: updData, error: updError } = await supabase.functions.invoke('update-employee', {
      body: { userId: deactivateTarget.id, departureDate: deactivateDate },
    });
    if (updError || updData?.error) {
      toast({ title: 'Error', description: updData?.error || updError?.message, variant: 'destructive' });
      setDeactivating(false);
      return;
    }

    const { data, error } = await supabase.functions.invoke('update-employee', {
      body: { userId: deactivateTarget.id, action: 'setActive', active: false },
    });
    if (error || data?.error) {
      toast({ title: 'Error', description: data?.error || error?.message, variant: 'destructive' });
    } else {
      toast({
        title: language === 'fr' ? 'Employé désactivé' : 'Employee deactivated',
        description: language === 'fr'
          ? 'Compteurs figés à la date de départ. Connexion bloquée.'
          : 'Counters frozen at departure date. Login blocked.',
      });
    }
    setDeactivating(false);
    setDeactivateTarget(null);
    fetchProfiles();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);

    const { data, error } = await supabase.functions.invoke('update-employee', {
      body: { userId: deleteTarget.id, action: 'delete' },
    });

    if (error || data?.error) {
      toast({ title: 'Error', description: data?.error || error?.message, variant: 'destructive' });
    } else {
      toast({ title: language === 'fr' ? 'Employé supprimé' : 'Employee deleted' });
      fetchProfiles();
    }
    setDeleting(false);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-foreground">{t('employees')}</h1>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="h-11 w-full sm:h-10 sm:w-auto">
              <UserPlus className="mr-2 h-4 w-4" />
              {t('addEmployee')}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('addEmployee')}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleInvite} className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div className="min-w-0 space-y-2">
                  <Label>{t('firstName')}</Label>
                  <Input value={form.firstName} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} required />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label>{t('lastName')}</Label>
                  <Input value={form.lastName} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} required />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t('email')}</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required />
              </div>
              <div className="space-y-2">
                <Label>{t('hireDate')}</Label>
                <Input type="date" value={form.hireDate} onChange={(e) => setForm((f) => ({ ...f, hireDate: e.target.value }))} />
              </div>
              <Button type="submit" className="h-11 w-full sm:h-10" disabled={inviting}>
                {inviting ? '...' : t('sendInvite')}
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Edit Employee Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('editEmployee')}{editingProfile ? ` — ${editingProfile.first_name} ${editingProfile.last_name}` : ''}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEdit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t('email')}</Label>
              <Input type="email" value={editForm.email} onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))} required />
            </div>
            {/* Phones: the two dates side by side; desktop keeps one field per row */}
            <div className="grid grid-cols-2 gap-3 sm:block sm:space-y-4">
            <div className="min-w-0 space-y-2">
              <Label>{t('hireDate')}</Label>
              <Input type="date" value={editForm.hireDate} onChange={(e) => setEditForm((f) => ({ ...f, hireDate: e.target.value }))} />
            </div>
            <div className="min-w-0 space-y-2">
              <Label>{language === 'fr' ? 'Date de départ' : 'Departure Date'}</Label>
              <Input type="date" value={editForm.departureDate} min={editForm.hireDate || undefined} onChange={(e) => setEditForm((f) => ({ ...f, departureDate: e.target.value }))} />
              <p className="hidden text-xs text-muted-foreground sm:block">
                {language === 'fr'
                  ? 'Fige les compteurs de congés à cette date. Obligatoire avant désactivation.'
                  : 'Freezes leave counters at this date. Required before deactivation.'}
              </p>
            </div>
            <p className="col-span-2 -mt-1 text-xs text-muted-foreground sm:hidden">
              {language === 'fr'
                ? 'La date de départ fige les compteurs de congés. Obligatoire avant désactivation.'
                : 'The departure date freezes leave counters. Required before deactivation.'}
            </p>
            </div>
            {/* Phones: the two monthly accruals side by side under one heading */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:block sm:space-y-4">
            <p className="col-span-2 text-sm font-medium sm:hidden">{t('monthlyAccrual')} ({t('daysPerMonth')})</p>
            <div className="min-w-0 space-y-2">
              <Label>
                <span className="sm:hidden">{t('paidLeave')}</span>
                <span className="hidden sm:inline">{t('paidLeave')} — {t('monthlyAccrual')} ({t('daysPerMonth')})</span>
              </Label>
              <Input type="number" inputMode="decimal" step="0.01" min="0" value={editForm.monthlyAccrual} onChange={(e) => setEditForm((f) => ({ ...f, monthlyAccrual: e.target.value }))} />
            </div>
            <div className="min-w-0 space-y-2">
              <Label>
                <span className="sm:hidden">{t('publicHoliday')}</span>
                <span className="hidden sm:inline">{t('publicHoliday')} — {t('monthlyAccrual')} ({t('daysPerMonth')})</span>
              </Label>
              <Input type="number" inputMode="decimal" step="0.01" min="0" value={editForm.monthlyHolidayAccrual} onChange={(e) => setEditForm((f) => ({ ...f, monthlyHolidayAccrual: e.target.value }))} />
            </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full text-muted-foreground sm:h-10"
              onClick={handleResetPassword}
              disabled={resettingPassword}
            >
              <KeyRound className="mr-2 h-4 w-4" />
              {resettingPassword ? '...' : (language === 'fr' ? 'Réinitialiser le mot de passe' : 'Reset Password')}
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-11 flex-1 sm:h-10" onClick={() => setEditDialogOpen(false)}>{t('cancel')}</Button>
              <Button type="submit" className="h-11 flex-1 sm:h-10" disabled={saving}>{saving ? '...' : t('save')}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Temp password dialog */}
      <Dialog open={tempPasswordDialogOpen} onOpenChange={(open) => { if (!open) { setTempPasswordDialogOpen(false); setTempPassword(null); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{language === 'fr' ? 'Nouveau mot de passe' : 'New Password'}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {language === 'fr'
              ? 'Voici le mot de passe temporaire. Envoyez-le à l\'employé et demandez-lui de le changer après sa première connexion.'
              : 'Here is the temporary password. Send it to the employee and ask them to change it after first login.'}
          </p>
          <div className="flex items-center gap-2 mt-2">
            <code className="min-w-0 flex-1 break-all rounded bg-muted px-3 py-2 font-mono text-sm select-all">{tempPassword}</code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-11 w-11 shrink-0 p-0 sm:h-9 sm:w-auto sm:px-3"
              aria-label={language === 'fr' ? 'Copier' : 'Copy'}
              onClick={() => {
                if (tempPassword) {
                  navigator.clipboard.writeText(tempPassword);
                  toast({ title: language === 'fr' ? 'Copié !' : 'Copied!' });
                }
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Deactivate confirmation — departure date is mandatory */}
      <Dialog open={!!deactivateTarget} onOpenChange={(open) => !open && setDeactivateTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {language === 'fr' ? 'Désactiver' : 'Deactivate'}{deactivateTarget ? ` ${deactivateTarget.first_name} ${deactivateTarget.last_name}` : ''} ?
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); handleDeactivate(); }} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {language === 'fr'
                ? 'La date de départ est obligatoire : elle fige les compteurs de congés à cette date. L\'employé ne pourra plus se connecter à la plateforme.'
                : 'The departure date is required: it freezes leave counters at that date. The employee will no longer be able to sign in.'}
            </p>
            <div className="space-y-2">
              <Label>{language === 'fr' ? 'Date de départ' : 'Departure Date'}</Label>
              <Input
                type="date"
                value={deactivateDate}
                min={deactivateTarget?.hire_date || undefined}
                onChange={(e) => setDeactivateDate(e.target.value)}
                required
              />
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-11 flex-1 sm:h-10" onClick={() => setDeactivateTarget(null)}>{t('cancel')}</Button>
              <Button type="submit" variant="destructive" className="h-11 flex-1 sm:h-10" disabled={deactivating || !deactivateDate}>
                {deactivating ? '...' : (language === 'fr' ? 'Désactiver' : 'Deactivate')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{language === 'fr' ? 'Supprimer cet employé ?' : 'Delete this employee?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {language === 'fr'
                ? `Cette action supprimera définitivement ${deleteTarget?.first_name} ${deleteTarget?.last_name} et toutes ses données.`
                : `This will permanently delete ${deleteTarget?.first_name} ${deleteTarget?.last_name} and all their data.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting ? '...' : (language === 'fr' ? 'Supprimer' : 'Delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Phones: one card per employee instead of an 8-column table */}
      <div className="space-y-3 md:hidden">
        {profiles.map((p) => {
          const paidTaken = approvedPaidMap[p.id] || 0;
          const holidayTaken = approvedHolidayMap[p.id] || 0;
          const paidBalance = computeLeaveBalance(p, paidTaken);
          const holidayBal = computeHolidayBalance(p, holidayTaken);
          const paidAccrued = computeAccruedPaid(p);
          const holidayAccrued = computeAccruedHoliday(p);
          const totalTaken = totalLeaveTaken[p.id] || 0;
          return (
            <Card key={p.id} className={`shadow-sm ${p.is_active ? '' : 'opacity-80'}`}>
              <CardContent className="space-y-3 p-4">
                <button type="button" className="flex min-h-11 w-full min-w-0 items-center gap-3 text-left" onClick={() => openDetail(p)}>
                  <Avatar className="h-9 w-9 shrink-0">
                    <AvatarImage src={p.avatar_url || undefined} />
                    <AvatarFallback className="text-xs">
                      {p.first_name?.[0]}{p.last_name?.[0]}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground break-words">{p.first_name} {p.last_name}</p>
                    <p className="break-all text-xs text-muted-foreground">{p.email}</p>
                  </div>
                  <Badge className="shrink-0" variant={p.is_active ? 'success' : 'secondary'}>
                    {p.is_active ? t('active') : t('inactive')}
                  </Badge>
                </button>
                <div className="grid grid-cols-3 gap-2 rounded-md bg-muted/50 p-2 text-center">
                  <div className="min-w-0">
                    <p className="text-[11px] leading-tight text-muted-foreground">{t('paidLeave')}</p>
                    <p className={`font-semibold ${paidBalance < 0 ? 'text-destructive' : 'text-foreground'}`}>{paidBalance.toFixed(2)}</p>
                    <p className="text-[11px] text-muted-foreground">{paidTaken.toFixed(1)} / {paidAccrued.toFixed(1)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] leading-tight text-muted-foreground">{t('publicHoliday')}</p>
                    <p className={`font-semibold ${holidayBal < 0 ? 'text-destructive' : 'text-foreground'}`}>{holidayBal.toFixed(2)}</p>
                    <p className="text-[11px] text-muted-foreground">{holidayTaken.toFixed(1)} / {holidayAccrued.toFixed(1)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] leading-tight text-muted-foreground">{language === 'fr' ? 'Total pris' : 'Total taken'}</p>
                    <p className="font-semibold text-foreground">{totalTaken.toFixed(1)}</p>
                    <p className="text-[11px] text-muted-foreground">/ {(paidAccrued + holidayAccrued).toFixed(1)}</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('hireDate')} : {p.hire_date ? formatDate(p.hire_date, language) : '—'}
                  {p.departure_date && (
                    <span className="text-destructive/80"> → {formatDate(p.departure_date, language)}</span>
                  )}
                </p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="h-11 flex-1" onClick={() => openEdit(p)}>
                    <Pencil className="mr-1.5 h-4 w-4" />
                    {language === 'fr' ? 'Modifier' : 'Edit'}
                  </Button>
                  <Button variant="outline" size="sm" className="h-11 flex-1" onClick={() => toggleActive(p)}>
                    {p.is_active ? t('deactivate') : t('activate')}
                  </Button>
                  {!p.is_active && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-11 w-11 shrink-0 p-0 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(p)}
                      aria-label={language === 'fr' ? 'Supprimer' : 'Delete'}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="hidden shadow-sm md:block">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('employee')}</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('email')}</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('hireDate')}</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('paidLeave')}</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('publicHoliday')}</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">{language === 'fr' ? 'Total congés pris' : 'Total Leave Taken'}</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">{t('status')}</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground"></th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => {
                  const paidTaken = approvedPaidMap[p.id] || 0;
                  const holidayTaken = approvedHolidayMap[p.id] || 0;
                  const paidBalance = computeLeaveBalance(p, paidTaken);
                  const holidayBal = computeHolidayBalance(p, holidayTaken);
                  const paidAccrued = computeAccruedPaid(p);
                  const holidayAccrued = computeAccruedHoliday(p);
                  const totalTaken = totalLeaveTaken[p.id] || 0;
                  return (
                    <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors cursor-pointer" onClick={() => openDetail(p)}>
                      <td className="px-4 py-3 font-medium text-foreground">
                        <div className="flex items-center gap-2">
                          <Avatar className="h-7 w-7">
                            <AvatarImage src={p.avatar_url || undefined} />
                            <AvatarFallback className="text-[10px]">
                              {p.first_name?.[0]}{p.last_name?.[0]}
                            </AvatarFallback>
                          </Avatar>
                          {p.first_name} {p.last_name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{p.email}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {p.hire_date ? formatDate(p.hire_date, language) : '—'}
                        {p.departure_date && (
                          <span className="block text-xs text-destructive/80">
                            → {formatDate(p.departure_date, language)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`font-medium ${paidBalance < 0 ? 'text-destructive' : 'text-foreground'}`}>
                          {paidBalance.toFixed(2)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {paidTaken.toFixed(1)} / {paidAccrued.toFixed(1)} {language === 'fr' ? 'pris' : 'taken'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`font-medium ${holidayBal < 0 ? 'text-destructive' : 'text-foreground'}`}>
                          {holidayBal.toFixed(2)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {holidayTaken.toFixed(1)} / {holidayAccrued.toFixed(1)} {language === 'fr' ? 'pris' : 'taken'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-foreground font-medium">{totalTaken.toFixed(1)}</span>
                        <span className="block text-xs text-muted-foreground">
                          / {(paidAccrued + holidayAccrued).toFixed(1)} {language === 'fr' ? 'cumulés' : 'accrued'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={p.is_active ? 'success' : 'secondary'}>
                          {p.is_active ? t('active') : t('inactive')}
                        </Badge>
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(p)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => toggleActive(p)}>
                            {p.is_active ? t('deactivate') : t('activate')}
                          </Button>
                          {!p.is_active && (
                            <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(p)} className="text-destructive hover:text-destructive">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Employee Leave Detail Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-2xl sm:max-h-[80vh]">
          <DialogHeader>
            <DialogTitle>
              {detailProfile ? `${detailProfile.first_name} ${detailProfile.last_name}` : ''} — {language === 'fr' ? 'Congés approuvés' : 'Approved Leaves'}
            </DialogTitle>
          </DialogHeader>
          {detailLeaves.length === 0 ? (
            <p className="text-muted-foreground text-sm py-4">{language === 'fr' ? 'Aucun congé approuvé.' : 'No approved leaves.'}</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('type')}</TableHead>
                    <TableHead>{t('startDate')}</TableHead>
                    <TableHead>{t('endDate')}</TableHead>
                    <TableHead className="text-right">{language === 'fr' ? 'Jours' : 'Days'}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detailLeaves.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        <Badge variant="outline">{t(l.type === 'paid_leave' ? 'paidLeave' : l.type === 'public_holiday' ? 'publicHoliday' : l.type === 'sick_leave' ? 'sickLeave' : l.type === 'unpaid_leave' ? 'unpaidLeave' : 'other')}</Badge>
                      </TableCell>
                      <TableCell>{formatDate(l.start_date, language)}</TableCell>
                      <TableCell>{formatDate(l.end_date, language)}</TableCell>
                      <TableCell className="text-right font-medium">{Number(l.number_of_days).toFixed(1)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex justify-end border-t pt-3 mt-2">
                <span className="font-semibold text-foreground">
                  {language === 'fr' ? 'Total' : 'Total'}: {detailLeaves.reduce((s, l) => s + Number(l.number_of_days), 0).toFixed(1)} {language === 'fr' ? 'jours' : 'days'}
                </span>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
