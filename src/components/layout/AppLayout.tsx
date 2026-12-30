import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  LayoutDashboard,
  CalendarPlus,
  ClipboardList,
  User,
  CalendarDays,
  Users,
  LogOut,
  Menu,
  X,
  Globe,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import techflowLogo from '@/assets/TechFlow_Logo.png';
import NotificationBell from '@/components/NotificationBell';

interface AppLayoutProps {
  children: React.ReactNode;
}

export default function AppLayout({ children }: AppLayoutProps) {
  const { role, profile, signOut } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const isAdmin = role === 'admin';

  const employeeLinks = [
    { to: '/dashboard', icon: LayoutDashboard, label: t('dashboard') },
    { to: '/new-request', icon: CalendarPlus, label: t('newRequest') },
    { to: '/my-leave', icon: ClipboardList, label: t('myLeave') },
    { to: '/profile', icon: User, label: t('myProfile') },
  ];

  const adminLinks = [
    { to: '/dashboard', icon: LayoutDashboard, label: t('dashboard') },
    { to: '/team-calendar', icon: CalendarDays, label: t('teamVacationCalendar') },
    { to: '/employees', icon: Users, label: t('employees') },
    { to: '/profile', icon: User, label: t('myProfile') },
  ];

  const links = isAdmin ? adminLinks : employeeLinks;

  const displayName = profile
    ? `${profile.first_name} ${profile.last_name}`.trim() || profile.email
    : '';

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-card transition-transform duration-200 lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Logo */}
        <div className="flex h-16 items-center justify-between px-6 border-b border-border">
          <img src={techflowLogo} alt="TechFlow" className="h-8 w-auto" />
          <button
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-md lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label={language === 'fr' ? 'Fermer le menu' : 'Close menu'}
          >
            <X className="h-5 w-5 text-muted-foreground" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-4">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors lg:py-2.5',
                  isActive
                    ? 'bg-sidebar-accent text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )
              }
            >
              <link.icon className="h-5 w-5" />
              {link.label}
            </NavLink>
          ))}
        </nav>

        {/* Bottom section */}
        <div className="border-t border-border p-4 space-y-3">
          {/* Language toggle */}
          <button
            onClick={() => setLanguage(language === 'en' ? 'fr' : 'en')}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-muted-foreground lg:py-2.5 hover:bg-muted hover:text-foreground transition-colors"
          >
            <Globe className="h-5 w-5" />
            {language === 'en' ? 'Français' : 'English'}
          </button>

          {/* User info with avatar */}
          {displayName && (
            <div className="flex items-center gap-3 px-3 py-2">
              <Avatar className="h-8 w-8">
                <AvatarImage src={profile?.avatar_url || undefined} />
                <AvatarFallback className="text-xs">
                  {profile?.first_name?.[0]}{profile?.last_name?.[0]}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{displayName}</p>
                <p className="text-xs text-muted-foreground capitalize">{role}</p>
              </div>
            </div>
          )}

          <Button
            variant="ghost"
            className="h-11 w-full justify-start gap-3 text-muted-foreground hover:text-destructive lg:h-10"
            onClick={signOut}
          >
            <LogOut className="h-5 w-5" />
            {t('logout')}
          </Button>
        </div>
      </aside>

      {/* Main content */}
      {/* min-w-0: lets wide children (tables) scroll inside instead of widening the page */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card px-2 lg:hidden">
          <div className="flex items-center gap-2">
            <button
              className="flex h-11 w-11 items-center justify-center rounded-md hover:bg-muted"
              onClick={() => setSidebarOpen(true)}
              aria-label={language === 'fr' ? 'Ouvrir le menu' : 'Open menu'}
              aria-expanded={sidebarOpen}
            >
              <Menu className="h-6 w-6 text-foreground" />
            </button>
            <img src={techflowLogo} alt="TechFlow" className="h-7 w-auto" />
          </div>
          {isAdmin && <NotificationBell />}
        </header>

        {/* Desktop notification bell */}
        {isAdmin && (
          <div className="hidden lg:flex items-center justify-end px-8 pt-4">
            <NotificationBell />
          </div>
        )}

        <main className="min-w-0 flex-1 p-4 md:p-8">
          <div className="mx-auto max-w-7xl animate-fade-in">{children}</div>
        </main>
      </div>
    </div>
  );
}
