import { PasswordSettings } from "./password-settings";
import { ProfileSettings } from "./profile-settings";
import { ThemeSettings } from "./theme-settings";
import { NotificationSettings } from "./notification-settings";

export function SettingsView() {
  return <section className="max-w-2xl space-y-6">
    <div><h1 className="text-3xl font-semibold">Settings</h1><p className="mt-2 text-sm text-muted-foreground">Manage your profile and preferences.</p></div>
    <ProfileSettings />
    <PasswordSettings />
    <ThemeSettings />
    <NotificationSettings />
  </section>;
}
