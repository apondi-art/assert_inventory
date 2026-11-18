'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck, Loader2, ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { PhoneInput } from '@/components/ui/PhoneInput';

const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirm_password: z.string(),
  full_name: z.string().min(2, 'Full name is required'),
  phone: z.string().optional(),
}).refine((data) => data.password === data.confirm_password, {
  message: "Passwords don't match",
  path: ['confirm_password'],
});

type RegisterForm = z.infer<typeof registerSchema>;
function PasswordStrengthIndicator({ password }: { password: string }) {
  const requirements = [
    { label: 'At least 8 characters',      met: password.length >= 8 },
    { label: 'One uppercase letter (A–Z)',  met: /[A-Z]/.test(password) },
    { label: 'One lowercase letter (a–z)',  met: /[a-z]/.test(password) },
    { label: 'One number (0–9)',            met: /[0-9]/.test(password) },
    { label: 'One special character',       met: /[^a-zA-Z0-9]/.test(password) },
  ];

  return (
    <ul className="mt-2 space-y-1">
      {requirements.map(({ label, met }) => (
        <li key={label} className="flex items-center gap-2 text-xs">
          {met
            ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
            : <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
          }
          <span className={met ? 'text-emerald-600' : 'text-slate-400'}>{label}</span>
        </li>
      ))}
    </ul>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-main" /></div>}>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const { register: registerUser } = useAuth();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const prefilledEmail = searchParams.get('email');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const { register, handleSubmit, control, formState: { errors } } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: prefilledEmail || '' },
  });

  const password = useWatch({ control, name: 'password', defaultValue: '' });

  const onSubmit = async (data: RegisterForm) => {
    setIsLoading(true);
    setError('');
    setErrorCode(null);
    try {
      await registerUser({
        email: data.email,
        password: data.password,
        full_name: data.full_name,
        phone: data.phone,
        invite_token: inviteToken || undefined,
      });
    } catch (err) {
      const error = err as { response?: { data?: { error?: string; errors?: string[]; code?: string } } };
      const errorMessage = error.response?.data?.error || error.response?.data?.errors?.[0] || 'Registration failed.';
      const code = error.response?.data?.code || null;
      setError(errorMessage);
      setErrorCode(code);
    } finally {
      setIsLoading(false);
    }
  };

  if (!inviteToken) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-sm text-center space-y-4">
          <div className="flex justify-center">
            <div className="rounded-full bg-slate-100 p-4">
              <ShieldCheck className="h-10 w-10 text-slate-400" />
            </div>
          </div>
          <h1 className="text-xl font-semibold text-slate-900">Invitation Required</h1>
          <p className="text-sm text-slate-500">Registration is by invitation only. Please use the link sent to your email address.</p>
          <Link href="/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-main hover:underline">
            Back to sign in <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2 mb-8">
          <ShieldCheck className="h-7 w-7 text-main" />
          <span className="font-semibold text-slate-900">KatIMS</span>
        </div>

        <h1 className="text-2xl font-bold text-slate-900">Create your account</h1>
        <p className="text-sm text-slate-500 mt-1">Complete your registration to get started</p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4">
          {error && (
            <div className={`p-3 text-sm rounded-lg border ${errorCode === 'ALREADY_REGISTERED' ? 'text-amber-700 bg-amber-50 border-amber-100' : 'text-red-600 bg-red-50 border-red-100'}`}>
              <p>{error}</p>
              {errorCode === 'ALREADY_REGISTERED' && (
                <p className="mt-2">
                  <Link href="/login" className="font-medium text-main hover:underline">
                    Click here to login →
                  </Link>
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="full_name">Full Name <span className="text-red-500">*</span></Label>
            <Input id="full_name" placeholder="Jane Mwangi" {...register('full_name')} error={errors.full_name?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">Email <span className="text-red-500">*</span></Label>
            <Input id="email" type="email" placeholder="name@example.com" {...register('email')} error={errors.email?.message} disabled={!!prefilledEmail} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone <span className="text-red-500">*</span></Label>
            <Controller
              name="phone"
              control={control}
              render={({ field }) => (
                <PhoneInput
                  id="phone"
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="07XX XXX XXX"
                />
              )}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password <span className="text-red-500">*</span></Label>
            <PasswordInput
              id="password"
              placeholder="Create a password"
              {...register('password')}
              error={errors.password?.message}
            />
            {password && <PasswordStrengthIndicator password={password} />}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm_password">Confirm Password <span className="text-red-500">*</span></Label>
            <PasswordInput
              id="confirm_password"
              placeholder="Confirm your password"
              {...register('confirm_password')}
              error={errors.confirm_password?.message}
            />
          </div>

          <Button type="submit" className="w-full mt-2" size="lg" disabled={isLoading}>
            {isLoading
              ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              : <ArrowRight className="mr-2 h-4 w-4" />
            }
            Create Account
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link href="/login" className="text-main hover:underline font-medium">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
