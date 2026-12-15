import {
  Bell,
  Building2,
  Database,
  KeyRound,
  Languages,
  SlidersHorizontal,
  Sun,
  UserRound,
} from "lucide-react";

export const settingsNavigation = [
  { id: "Profile", label: "Profile & Account", icon: UserRound },
  { id: "Organization", label: "Organization", icon: Building2 },
  { id: "Matching", label: "Matching Engine", icon: SlidersHorizontal },
  { id: "Security", label: "Security & Access", icon: KeyRound },
  { id: "Language", label: "Language & Script", icon: Languages },
  { id: "Appearance", label: "Appearance", icon: Sun },
  { id: "Notifications", label: "Notifications", icon: Bell },
  { id: "DataPrivacy", label: "Data & Privacy", icon: Database },
] as const;

export type SettingsSection = (typeof settingsNavigation)[number]["id"];
