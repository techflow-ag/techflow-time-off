import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Camera } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { computeLeaveBalance, computeHolidayBalance } from '@/lib/leaveBalance';
import { formatDate } from '@/lib/utils';
import type { Tables } from '@/integrations/supabase/types';

export default function Profile() {
  const { profile, user } = useAuth();
  const { t, language } = useLanguage();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [firstName, setFirstName] = useState(profile?.first_name || '');
  const [lastName, setLastName] = useState(profile?.last_name || '');
  const [emailField, setEmailField] = useState(profile?.email || '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const [approvedPaidDays, setApprovedPaidDays] = useState(0);
  const [approvedHolidayDays, setApprovedHolidayDays] = useState(0);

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

  useEffect(() => {
    if (profile) {
      setFirstName(profile.first_name || '');
      setLastName(profile.last_name || '');
      setEmailField(profile.email || '');
      setAvatarUrl(profile.avatar_url || null);
    }
  }, [profile]);

  const paidBalance = profile ? computeLeaveBalance(profile, approvedPaidDays) : 0;
  const holidayBalance = profile ? computeHolidayBalance(profile, approvedHolidayDays) : 0;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setUploadingAvatar(true);
    const filePath = `${user.id}/avatar.${file.name.split('.').pop()}`;

    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, file, { upsert: true });

    if (uploadError) {
      toast({ title: 'Error', description: uploadError.message, variant: 'destructive' });
      setUploadingAvatar(false);
      return;
    }

    const { data: { publicUrl } } = supabase.storage
      .from('avatars')
      .getPublicUrl(filePath);

    const url = `${publicUrl}?v=${Date.now()}`;

    await supabase.from('profiles').update({ avatar_url: url }).eq('id', user.id);
    setAvatarUrl(url);
    toast({ title: language === 'fr' ? 'Photo mise à jour' : 'Photo updated' });
    setUploadingAvatar(false);
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);

    const { error: profileError } = await supabase
      .from('profiles')
      .update({ first_name: firstName.trim(), last_name: lastName.trim() })
      .eq('id', user.id);

    if (profileError) {
      toast({ title: 'Error', description: profileError.message, variant: 'destructive' });
      setSaving(false);
      return;
    }

    if (emailField.trim() !== profile?.email) {
      const { error: emailError } = await supabase.auth.updateUser({ email: emailField.trim() });
      if (emailError) {
        toast({ title: 'Error', description: emailError.message, variant: 'destructive' });
        setSaving(false);
        return;
      }
      await supabase.from('profiles').update({ email: emailField.trim() }).eq('id', user.id);
      toast({
        title: language === 'fr' ? 'Email de confirmation envoyé' : 'Confirmation email sent',
        description: language === 'fr' ? 'Vérifiez votre boîte mail pour confirmer le changement' : 'Check your inbox to confirm the change',
      });
    }

    toast({ title: language === 'fr' ? 'Profil mis à jour' : 'Profile updated' });
    setEditing(false);
    setSaving(false);
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;

    if (newPassword.length < 6) {
      toast({ title: 'Error', description: language === 'fr' ? 'Le mot de passe doit contenir au moins 6 caractères' : 'Password must be at least 6 characters', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ title: 'Error', description: language === 'fr' ? 'Les mots de passe ne correspondent pas' : 'Passwords do not match', variant: 'destructive' });
      return;
    }

    setChangingPassword(true);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: profile.email,
      password: currentPassword,
    });

    if (signInError) {
      toast({ title: 'Error', description: language === 'fr' ? 'Mot de passe actuel incorrect' : 'Current password is incorrect', variant: 'destructive' });
      setChangingPassword(false);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: language === 'fr' ? 'Mot de passe modifié' : 'Password updated' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
    setChangingPassword(false);
  };

  if (!profile) return null;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-foreground">{t('myProfile')}</h1>

      {/* Avatar & Personal Info */}
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{language === 'fr' ? 'Informations personnelles' : 'Personal Information'}</CardTitle>
            {!editing && (
              <Button variant="outline" size="sm" className="h-11 shrink-0 px-4 sm:h-9 sm:px-3" onClick={() => setEditing(true)}>
                {language === 'fr' ? 'Modifier' : 'Edit'}
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Avatar upload */}
          <div className="flex min-w-0 items-center gap-4">
            <div className="relative group shrink-0">
              <Avatar className="h-16 w-16 sm:h-20 sm:w-20">
                <AvatarImage src={avatarUrl || undefined} />
                <AvatarFallback className="text-lg">
                  {profile.first_name?.[0]}{profile.last_name?.[0]}
                </AvatarFallback>
              </Avatar>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
                aria-label={language === 'fr' ? 'Changer la photo' : 'Change photo'}
                className="absolute inset-0 flex items-center justify-center rounded-full bg-foreground/50 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Camera className="h-5 w-5 text-background" />
              </button>
              {/* Touch screens have no hover: show a visible camera badge */}
              <span className="pointer-events-none absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground sm:hidden">
                <Camera className="h-3.5 w-3.5" />
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarUpload}
              />
            </div>
            <div className="min-w-0">
              <p className="font-medium text-foreground break-words">{profile.first_name} {profile.last_name}</p>
              <p className="text-sm text-muted-foreground break-all">{profile.email}</p>
              {uploadingAvatar && <p className="text-xs text-muted-foreground">{language === 'fr' ? 'Envoi...' : 'Uploading...'}</p>}
            </div>
          </div>

          {editing ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div className="min-w-0 space-y-2">
                  <Label>{t('firstName')}</Label>
                  <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label>{t('lastName')}</Label>
                  <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t('email')}</Label>
                <Input type="email" value={emailField} onChange={(e) => setEmailField(e.target.value)} />
              </div>
              <div className="flex gap-2">
                <Button className="h-11 flex-1 sm:h-10 sm:flex-none" onClick={handleSave} disabled={saving}>
                  {saving ? '...' : t('save')}
                </Button>
                <Button variant="outline" className="h-11 flex-1 sm:h-10 sm:flex-none" onClick={() => { setEditing(false); setEmailField(profile.email); }}>
                  {t('cancel')}
                </Button>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-4">
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">{t('firstName')}</p>
                <p className="font-medium text-foreground break-words">{profile.first_name || '—'}</p>
              </div>
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">{t('lastName')}</p>
                <p className="font-medium text-foreground break-words">{profile.last_name || '—'}</p>
              </div>
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <p className="text-sm text-muted-foreground">{t('email')}</p>
                <p className="font-medium text-foreground break-all">{profile.email}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t('hireDate')}</p>
                <p className="font-medium text-foreground">{profile.hire_date ? formatDate(profile.hire_date, language) : '—'}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Balance card */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>{t('leaveBalance')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">{t('paidLeave')}</p>
              <p className={`text-3xl font-bold ${paidBalance < 0 ? 'text-destructive' : 'text-foreground'}`}>{paidBalance.toFixed(2)}</p>
              <p className="text-xs text-muted-foreground">+{Number(profile.monthly_accrual).toFixed(2)} {t('daysPerMonth')}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{t('publicHoliday')}</p>
              <p className={`text-3xl font-bold ${holidayBalance < 0 ? 'text-destructive' : 'text-foreground'}`}>{holidayBalance.toFixed(2)}</p>
              <p className="text-xs text-muted-foreground">+{Number(profile.monthly_holiday_accrual).toFixed(2)} {t('daysPerMonth')}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Password change card */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>{language === 'fr' ? 'Changer le mot de passe' : 'Change Password'}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div className="space-y-2">
              <Label>{language === 'fr' ? 'Mot de passe actuel' : 'Current Password'}</Label>
              <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <Label>{language === 'fr' ? 'Nouveau mot de passe' : 'New Password'}</Label>
              <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} />
            </div>
            <div className="space-y-2">
              <Label>{language === 'fr' ? 'Confirmer le mot de passe' : 'Confirm Password'}</Label>
              <Input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={6} />
            </div>
            <Button type="submit" className="h-11 w-full sm:h-10 sm:w-auto" disabled={changingPassword}>
              {changingPassword ? '...' : (language === 'fr' ? 'Mettre à jour' : 'Update Password')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
