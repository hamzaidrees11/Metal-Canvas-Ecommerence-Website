import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSiteContent } from "@/lib/site-content";
import { isSafeMediaUrl, optimizeImageUrl } from "@/lib/store";
import AuthForm from "@/components/AuthForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }) {
  const [user, content, sp] = await Promise.all([
    getCurrentUser(),
    getSiteContent(),
    searchParams,
  ]);
  const params = sp || {};
  const rawNext = typeof params.next === "string" ? params.next : "";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const checkoutRequired = next === "/checkout" || next.startsWith("/checkout?");
  const customDesignRequired = next === "/custom-design" || next.startsWith("/custom-design?");
  if (user) redirect(user.role === "ADMIN" && next === "/" ? "/admin" : next);

  const authPages = content?.authPages || {};
  const rawImg = authPages.registerImage || "/images/tree_of_life.jpg";
  const safeImg = isSafeMediaUrl(rawImg) ? rawImg : "/images/tree_of_life.jpg";
  const quote = typeof authPages.registerQuote === "string" ? authPages.registerQuote.trim() : "";

  return (
    <div className="auth-wrap">
      <div className="auth-art">
        <img
          src={optimizeImageUrl(safeImg, 1200)}
          alt={authPages.registerImageAlt || "Handcrafted metal wall art by Metal Canvas"}
          fetchPriority="high"
        />
        {quote && <blockquote>“{quote}”</blockquote>}
      </div>
      <div className="auth-form-side">
        <AuthForm
          mode="register"
          next={next}
          checkoutRequired={checkoutRequired}
          customDesignRequired={customDesignRequired}
          customEyebrow={authPages.registerEyebrow}
          customHeading={authPages.registerHeading}
        />
      </div>
    </div>
  );
}
