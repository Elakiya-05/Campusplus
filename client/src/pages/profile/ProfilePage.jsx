import { useState } from 'react';
import { ShieldCheck, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authService } from '../../services/auth.service';
import { extractErrorMessage } from '../../utils/errors';

export function ProfilePage() {
  const { user, setUser, logout } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState({
    name: user?.name || '',
    department: user?.department || '',
    studentOrEmployeeId: user?.studentOrEmployeeId || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await authService.updateMe(profile);
      setUser(updated);
      addToast({ title: 'Profile updated', type: 'success' });
    } catch (err) {
      addToast({
        title: 'Update failed',
        message: extractErrorMessage(err),
        type: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await authService.changePassword(passwords);
      addToast({
        title: 'Password updated',
        message: 'Please sign in with your new password.',
        type: 'success',
      });
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      addToast({
        title: 'Password change failed',
        message: extractErrorMessage(err),
        type: 'error',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Profile & Security</h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage your campus profile details and account password.
        </p>
      </div>

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/30">
              <UserIcon className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">{user?.name}</h2>
              <p className="text-xs text-slate-400">{user?.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="cyan" className="capitalize">
              {user?.role}
            </Badge>
            {user?.canApproveBookings && (
              <Badge variant="violet">
                <ShieldCheck className="mr-1 h-3 w-3" />
                Approver
              </Badge>
            )}
          </div>
        </div>

        <form onSubmit={handleProfileSave} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-slate-300">Full Name</label>
              <input
                id="profile-name"
                type="text"
                required
                minLength={2}
                value={profile.name}
                onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 focus-ring"
              />
            </div>
            <div>
              <label htmlFor="profile-department" className="block text-xs font-medium text-slate-300">Department</label>
              <input
                id="profile-department"
                type="text"
                value={profile.department}
                onChange={(e) => setProfile((p) => ({ ...p, department: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 focus-ring"
              />
            </div>
          </div>

          <div className="sm:w-1/2">
            <label htmlFor="profile-student-id" className="block text-xs font-medium text-slate-300">
              Student / Employee ID
            </label>
            <input
              id="profile-student-id"
              type="text"
              value={profile.studentOrEmployeeId}
              onChange={(e) =>
                setProfile((p) => ({ ...p, studentOrEmployeeId: e.target.value }))
              }
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 focus-ring"
            />
          </div>

          <Button type="submit" loading={savingProfile}>
            Save Profile Changes
          </Button>
        </form>
      </Card>

      <Card className="p-6">
        <h2 className="text-base font-semibold text-slate-100">Change Password</h2>
        <p className="mt-1 text-xs text-slate-400">
          Changing your password revokes active refresh sessions and requires logging in again.
        </p>

        <form onSubmit={handlePasswordSave} className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profile-current-password" className="block text-xs font-medium text-slate-300">Current Password</label>
            <input
              id="profile-current-password"
              type="password"
              required
              value={passwords.currentPassword}
              onChange={(e) =>
                setPasswords((p) => ({ ...p, currentPassword: e.target.value }))
              }
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 focus-ring"
            />
          </div>
          <div>
            <label htmlFor="profile-new-password" className="block text-xs font-medium text-slate-300">New Password</label>
            <input
              id="profile-new-password"
              type="password"
              required
              minLength={8}
              value={passwords.newPassword}
              onChange={(e) => setPasswords((p) => ({ ...p, newPassword: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3.5 py-2 text-sm text-slate-100 focus-ring"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="secondary" loading={savingPassword}>
              Update Password
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
