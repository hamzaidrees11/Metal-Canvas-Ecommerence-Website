import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import AuthForm from "@/components/AuthForm";

export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }) {
  const user = await getCurrentUser();
  const sp = (await searchParams) || {};
  const rawNext = typeof sp.next === "string" ? sp.next : "";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  if (user) redirect(user.role === "ADMIN" ? "/admin" : next);

  return (
    <div className="auth-wrap">
      <div className="auth-art">
        <img src="/images/tree_of_life.jpg" alt="Copper Tree of Life metal wall art" />
        <blockquote>“Track your orders, save your details and shop faster next time.”</blockquote>
      </div>
      <div className="auth-form-side">
        <AuthForm mode="register" next={next} />
      </div>
    </div>
  );
}
