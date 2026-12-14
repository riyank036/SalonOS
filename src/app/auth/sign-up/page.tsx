import Link from "next/link";
import { BrandMark } from "@/components/shell/app-shell";
import { SignUpForm } from "@/modules/identity-access/presentation/auth-forms";

export default function SignUpPage() {
  return <main className="auth-layout"><aside className="auth-aside"><BrandMark/><div className="auth-quote"><p className="eyebrow" style={{ color: "#d8ceff" }}>A calmer salon day</p><h1>Set up your workspace.</h1><p>Create an owner account, then add your organization, first branch, working hours and service categories.</p></div><div className="auth-feature"><span>✓</span> Your setup saves as you go</div></aside><section className="auth-main"><div className="auth-card"><p className="eyebrow">Get started</p><h1>Create an owner account</h1><p>We’ll email a confirmation link if your workspace requires it.</p><SignUpForm/><p className="auth-foot"><Link href="/auth/sign-in">Return to sign in</Link></p></div></section></main>;
}
