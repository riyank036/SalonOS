import { BrandMark } from "@/components/shell/app-shell";
import { SignInForm } from "@/modules/identity-access/presentation/auth-forms";

export default function SignInPage() {
  return <main className="auth-layout"><aside className="auth-aside"><BrandMark/><div className="auth-quote"><p className="eyebrow" style={{ color: "#d8ceff" }}>Salon operations, simplified</p><h1>Give every day a clearer rhythm.</h1><p>SalonOS AI is designed around calm front-desk moments, accountable daily close and better customer continuity.</p></div><div className="auth-feature"><span>✦</span> Secure organization access</div></aside><section className="auth-main"><div className="auth-card"><p className="eyebrow">Welcome back</p><h1>Sign in to SalonOS</h1><p>Use your work email to access your organization.</p><SignInForm/></div></section></main>;
}
