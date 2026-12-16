import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSiteContent } from "@/lib/site-content";
import { isSafeMediaUrl, optimizeImageUrl } from "@/lib/store";
import AuthForm from "@/components/AuthForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }) {
  const [user, content, sp] = await Promise.all([
    getCurrentUser(),
    getSiteContent(),
    searchParams,
  ]);
  const params = sp || {};
  const rawNext = typeof params.next === "string" ? params.next : "";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const justVerified = params.verified === "1";
  const reason = typeof params.reason === "string" ? params.reason.trim().toLowerCase() : "";
  const checkoutRequired = reason === "checkout" || next === "/checkout" || next.startsWith("/checkout?");
  const customDesignRequired =
    reason === "custom-design" || next === "/custom-design" || next.startsWith("/custom-design?");

  if (user) redirect(user.role === "ADMIN" && next === "/" ? "/admin" : next);

  const authPages = content?.authPages || {};
  const rawImg = authPages.loginImage || "/images/calligraphy_gold.jpg";
  const safeImg = isSafeMediaUrl(rawImg) ? rawImg : "/images/calligraphy_gold.jpg";
  const quote = typeof authPages.loginQuote === "string" ? authPages.loginQuote.trim() : "";

  return (
    <div className="auth-wrap">
      <div className="auth-art">
        <img
          src={optimizeImageUrl(safeImg, 1200)}
          alt={authPages.loginImageAlt || "Handcrafted metal decor by Metal Canvas"}
          fetchPriority="high"
        />
        {quote && <blockquote>“{quote}”</blockquote>}
      </div>
      <div className="auth-form-side">
        <AuthForm
          mode="login"
          next={next}
          justVerified={justVerified}
          checkoutRequired={checkoutRequired}
          customDesignRequired={customDesignRequired}
          customEyebrow={authPages.loginEyebrow}
          customHeading={authPages.loginHeading}
        />
      </div>
    </div>
  );
}
