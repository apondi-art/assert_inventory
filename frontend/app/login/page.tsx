'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Loader2, ArrowRight, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { PasswordInput } from '@/components/ui/PasswordInput';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

function LoginForm() {
  const { login } = useAuth();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get('redirect') || undefined;
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginForm) => {
    setIsLoading(true);
    // Don't clear error here - let user dismiss it manually
    try {
      await login(data.email, data.password, redirectUrl);
      // Only clear error on SUCCESS
      setError(null);
    } catch (err) {
      const errorMessage = (err as { response?: { data?: { error?: string } } }).response?.data?.error || 'Invalid credentials. Please try again.';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const dismissError = () => {
    setError(null);
  };

  return (
    <div className="min-h-screen flex">
      {/* Left panel — branding */}
      <div className="hidden lg:flex flex-col justify-between w-5/12 bg-slate-900 p-12">
        <div>
          <div className="flex items-center gap-2.5 mb-16">
            <ShieldCheck className="h-8 w-8 text-main" />
            <span className="text-white font-semibold text-lg tracking-tight">KatIMS</span>
          </div>
          <h1 className="text-4xl font-bold text-white leading-tight">
            Integrated Management System
          </h1>
          <p className="mt-4 text-slate-400 text-base leading-relaxed">
            Streamline procurement, project management, and departmental operations for Katito Town.
          </p>
        </div>

        <div className="space-y-5">
          {[
            { title: 'Procurement Workflow', desc: 'End-to-end requisition and approval tracking' },
            { title: 'Project Oversight', desc: 'Monitor project progress and milestones' },
            { title: 'Financial Control', desc: 'Payments and budget visibility in one place' },
          ].map(({ title, desc }) => (
            <div key={title} className="flex items-start gap-3">
              <div className="mt-0.5 h-5 w-5 rounded-full bg-main/20 flex items-center justify-center shrink-0">
                <div className="h-1.5 w-1.5 rounded-full bg-main" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">{title}</p>
                <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-12 bg-background">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="flex items-center gap-2 mb-10 lg:hidden">
            <ShieldCheck className="h-7 w-7 text-main" />
            <span className="font-semibold text-slate-900">KatIMS</span>
          </div>

          <h2 className="text-2xl font-bold text-slate-900">Sign in</h2>
          <p className="text-sm text-slate-500 mt-1">Enter your credentials to access your account</p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
            {error && (
              <div className="p-3 text-sm text-red-600 bg-red-50 rounded-lg border border-red-100 flex items-start justify-between">
                <span className="font-medium">{error}</span>
                <button 
                  type="button"
                  onClick={dismissError}
                  className="text-red-400 hover:text-red-600 ml-2 transition-colors shrink-0"
                  aria-label="Dismiss error"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                placeholder="name@example.com"
                {...register('email')}
                error={errors.email?.message}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link href="/forgot-password" className="text-xs text-main hover:underline">
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                id="password"
                placeholder="Enter your password"
                {...register('password')}
                error={errors.password?.message}
              />
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
              {isLoading
                ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                : <ArrowRight className="mr-2 h-4 w-4" />
              }
              Sign In
            </Button>
          </form>

          <div className="mt-6 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-500 text-center">
            Access is by invitation only. Contact your administrator for help.
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-main" /></div>}>
      <LoginForm />
    </Suspense>
  );
}
