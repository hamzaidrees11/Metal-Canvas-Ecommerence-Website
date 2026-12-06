"use client";

import { useRouter } from "next/navigation";

export default function LogoutButton({ className = "btn btn-ghost btn-sm" }) {
  const router = useRouter();
  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
    } catch {}
    router.replace("/login");
    router.refresh();
  }
  return (
    <button type="button" className={className} onClick={logout} id="logout-btn">
      Log out
    </button>
  );
}
