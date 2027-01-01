"use client";

import { useLocale } from "@/i18n/provider";
import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

type AuthFormProps = {
  mode: "login" | "registro";
};

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const en = useLocale() === "en";
  const l = (es: string, ingles: string) => (en ? ingles : es);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    const supabase = createClient();

    if (mode === "registro") {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/api/auth/callback`,
        },
      });
      setLoading(false);
      if (error) {
        setError(en ? error.message : traducirError(error.message));
        return;
      }
      setNotice(
        l("Cuenta creada. Revisa tu correo para confirmar tu dirección antes de iniciar sesión.", "Account created. Check your email to confirm your address before signing in."),
      );
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError(en ? error.message : traducirError(error.message));
      return;
    }
    router.refresh();
    router.push("/");
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-sm text-text-muted">
          {l("Correo electrónico", "Email")}
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-lg border border-border bg-surface-2 px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted focus:border-green-bright focus:outline-none"
          placeholder={l("tu@correo.com", "you@email.com")}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-sm text-text-muted">
          {l("Contraseña", "Password")}
        </label>
        <input
          id="password"
          type="password"
          required
          minLength={8}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-lg border border-border bg-surface-2 px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted focus:border-green-bright focus:outline-none"
          placeholder={l("Mínimo 8 caracteres", "At least 8 characters")}
        />
      </div>

      {error && (
        <p className="rounded-lg border border-data-down/30 bg-data-down/10 px-3.5 py-2.5 text-sm text-data-down">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-lg border border-green/30 bg-green/10 px-3.5 py-2.5 text-sm text-green-bright">
          {notice}
        </p>
      )}

      <Button type="submit" disabled={loading} className="mt-1 w-full py-2.5">
        {loading
          ? l("Un momento…", "One moment…")
          : mode === "login"
            ? l("Iniciar sesión", "Sign in")
            : l("Crear cuenta", "Create account")}
      </Button>

      <p className="text-center text-sm text-text-muted">
        {mode === "login" ? (
          <>
            {l("¿No tienes cuenta?", "No account yet?")}{" "}
            <Link href="/registro" className="text-green-bright hover:underline">
              {l("Regístrate gratis", "Sign up free")}
            </Link>
          </>
        ) : (
          <>
            {l("¿Ya tienes cuenta?", "Already have an account?")}{" "}
            <Link href="/login" className="text-green-bright hover:underline">
              {l("Inicia sesión", "Sign in")}
            </Link>
          </>
        )}
      </p>
    </form>
  );
}

function traducirError(message: string): string {
  if (message.includes("Invalid login credentials")) {
    return "Correo o contraseña incorrectos. Verifica tus datos e intenta de nuevo.";
  }
  if (message.includes("User already registered")) {
    return "Ya existe una cuenta con este correo. Intenta iniciar sesión.";
  }
  if (message.includes("Password should be")) {
    return "La contraseña debe tener al menos 8 caracteres.";
  }
  return message;
}
