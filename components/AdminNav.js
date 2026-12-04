"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BoxIcon,
  FolderIcon,
  GridIcon,
  MailIcon,
  ReceiptIcon,
  SettingsIcon,
  SparkIcon,
  StarIcon,
  TagIcon,
  UsersIcon,
} from "./Icons";

const LINKS = [
  { href: "/admin", label: "Overview", icon: GridIcon, exact: true },
  { href: "/admin/customize", label: "Page Customizer", icon: SparkIcon },
  { href: "/admin/orders", label: "Orders", icon: ReceiptIcon },
  { href: "/admin/custom-orders", label: "Custom Designs", icon: SparkIcon },
  { href: "/admin/products", label: "Products", icon: BoxIcon },
  { href: "/admin/categories", label: "Categories", icon: FolderIcon },
  { href: "/admin/coupons", label: "Coupons", icon: TagIcon },
  { href: "/admin/customers", label: "Customers", icon: UsersIcon },
  { href: "/admin/reviews", label: "Reviews", icon: StarIcon },
  { href: "/admin/messages", label: "Inquiries", icon: MailIcon },
  { href: "/admin/settings", label: "Store Settings", icon: SettingsIcon },
];

export default function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin navigation">
      {LINKS.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "active" : ""}>
            <Icon size={18} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
