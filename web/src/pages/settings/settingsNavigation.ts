import {
  Building2,
  Sun,
  UserRound,
} from "lucide-react";

export const settingsNavigation = [
  { id: "Profile", label: "Profile & Account", labelKm: "ប្រវត្តិរូប និងគណនី", icon: UserRound },
  { id: "Organization", label: "Organization", labelKm: "អង្គភាព", icon: Building2 },
  { id: "Appearance", label: "Appearance", labelKm: "រូបរាង", icon: Sun },
] as const;

export type SettingsSection =
  | "Profile"
  | "Organization"
  | "Matching"
  | "Security"
  | "Language"
  | "Appearance"
  | "Notifications"
  | "DataPrivacy";
