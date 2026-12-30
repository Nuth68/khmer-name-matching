import {
  Database,
  FileSearch,
  Fingerprint,
  Languages,
  LayoutDashboard,
  ScanLine,
  Users,
  Wand2,
  UserPlus,
} from "lucide-react";

export type UserRole = "admin" | "reviewer" | "analyst" | "developer";
export type SidebarLanguage = "en" | "km";

export type SidebarItem = {
  id: string;
  label: string;
  labelKm: string;
  route: string;
  icon: typeof LayoutDashboard;
  roles?: UserRole[];
  badge?: number;
  superAdminOnly?: boolean;
};

export type SidebarGroup = {
  id: string;
  label: string;
  labelKm: string;
  icon: typeof LayoutDashboard;
  items: SidebarItem[];
};

export const sidebarNavigation: SidebarGroup[] = [
  {
    id: "overview",
    label: "Overview",
    labelKm: "ទិដ្ឋភាពទូទៅ",
    icon: LayoutDashboard,
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        labelKm: "ផ្ទាំងគ្រប់គ្រង",
        route: "Dashboard",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    id: "identity",
    label: "Identity Management",
    labelKm: "ការគ្រប់គ្រងអត្តសញ្ញាណ",
    icon: Users,
    items: [
      {
        id: "records",
        label: "Identity Records",
        labelKm: "កំណត់ត្រាអត្តសញ្ញាណ",
        route: "Identity Records",
        icon: Users,
      },
      {
        id: "duplicates",
        label: "Duplicate Detection",
        labelKm: "រកឃើញទិន្នន័យស្ទួន",
        route: "Duplicate Detection",
        icon: Fingerprint,
      },
    ],
  },
  {
    id: "tools",
    label: "Intelligent Tools",
    labelKm: "ឧបករណ៍វៃឆ្លាត",
    icon: Wand2,
    items: [
      {
        id: "name-comparison",
        label: "Name Comparison",
        labelKm: "ប្រៀបធៀបឈ្មោះ",
        route: "Name Comparison",
        icon: Languages,
      },
      {
        id: "romanisation",
        label: "Khmer Romanisation",
        labelKm: "ការសរសេរខ្មែរជាអក្សរឡាតាំង",
        route: "Khmer Romanisation",
        icon: Languages,
      },
      {
        id: "live-scan",
        label: "Live Scan",
        labelKm: "ស្កេនផ្ទាល់",
        route: "Live Scan",
        icon: ScanLine,
      },
    ],
  },
  {
    id: "data",
    label: "Data Management",
    labelKm: "ការគ្រប់គ្រងទិន្នន័យ",
    icon: Database,
    items: [
      {
        id: "import-export",
        label: "Import & Export",
        labelKm: "នាំចូល និងនាំចេញ",
        route: "Import & Export",
        icon: Database,
        roles: ["admin", "analyst"],
      },
      {
        id: "data-quality",
        label: "Data Quality",
        labelKm: "គុណភាពទិន្នន័យ",
        route: "Data Quality",
        icon: FileSearch,
      },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    labelKm: "ការគ្រប់គ្រង",
    icon: UserPlus,
    items: [
      {
        id: "users",
        label: "Users",
        labelKm: "អ្នកប្រើប្រាស់",
        route: "Users",
        icon: Users,
        superAdminOnly: true,
      },
    ],
  },
];
