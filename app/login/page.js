import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import AuthForm from "@/components/AuthForm";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }) {
  const user = await getCurrentUser();
  const sp = (await searchParams) || {};
  const rawNext = typeof sp.next === "string" ? sp.next : "";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const justVerified = sp.verified === "1";
  const initialEmail = typeof sp.email === "string" ? sp.email.trim() : "";

  if (user) redirect(user.role === "ADMIN" ? "/admin" : next);

  return (
    <div className="auth-wrap">
      <div className="auth-art">
        <img src="/images/calligraphy_gold.jpg" alt="Gold Bismillah metal wall art" />
        <blockquote>“Every piece is cut, sanded and finished by hand in Lahore.”</blockquote>
      </div>
      <div className="auth-form-side">
        <AuthForm mode="login" next={next} initialEmail={initialEmail} justVerified={justVerified} />
      </div>
    </div>
  );
}
