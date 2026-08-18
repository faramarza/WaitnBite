import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { LocalAuthService } from './account';
import { supabase } from './supabase';
import type { AuthService, AuthUser, SignInMethod } from './types';

/**
 * Real accounts, backed by Supabase.
 *
 * Accounts are optional by design. Someone can use Wait 'n Bite forever without
 * signing in — the anonymous device identity below covers that case — and only
 * needs an account when they want their history to survive a new phone. Forcing
 * a login at onboarding costs users at the first screen, before the app has
 * shown them anything worth signing up for.
 *
 * Signing in adopts whatever is already on the device: nothing is wiped and
 * nothing is uploaded until the sync service runs.
 */
export class SupabaseAuthService implements AuthService {
  /** Keeps a device identity available even while signed out. */
  private local = new LocalAuthService();

  private toUser(
    supabaseUser: { id: string; email?: string | null; user_metadata?: Record<string, unknown> } | null,
  ): AuthUser | null {
    if (!supabaseUser) return null;
    const name = supabaseUser.user_metadata?.full_name;
    return {
      id: supabaseUser.id,
      email: supabaseUser.email ?? undefined,
      displayName: typeof name === 'string' ? name : undefined,
      isAnonymous: false,
    };
  }

  async currentUser(): Promise<AuthUser | null> {
    const client = supabase();
    if (!client) return this.local.currentUser();

    const { data } = await client.auth.getSession();
    return this.toUser(data.session?.user ?? null) ?? this.local.currentUser();
  }

  async signInAnonymously(): Promise<AuthUser> {
    const signedIn = await this.currentUser();
    if (signedIn && !signedIn.isAnonymous) return signedIn;
    return this.local.signInAnonymously();
  }

  async signOut(): Promise<void> {
    await supabase()?.auth.signOut();
    // The device identity stays, so the app keeps working signed out.
  }

  availableMethods(): SignInMethod[] {
    if (!supabase()) return [];
    const methods: SignInMethod[] = ['email'];
    if (Platform.OS === 'ios') methods.unshift('apple');
    methods.push('google');
    return methods;
  }

  async signInWithApple(): Promise<AuthUser> {
    const client = supabase();
    if (!client) throw new Error('No backend configured');

    // A nonce ties Apple's identity token to this specific request.
    const rawNonce = randomNonce();
    const hashedNonce = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      rawNonce,
    );

    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });

    if (!credential.identityToken) throw new Error('Apple did not return an identity token');

    const { data, error } = await client.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
      nonce: rawNonce,
    });
    if (error) throw error;

    const user = this.toUser(data.user);
    if (!user) throw new Error('Sign-in failed');
    return user;
  }

  async signInWithGoogle(): Promise<AuthUser> {
    const client = supabase();
    if (!client) throw new Error('No backend configured');

    const redirectTo = AuthSession.makeRedirectUri({ scheme: 'waitnbite', path: 'auth-callback' });

    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) throw error;
    if (!data.url) throw new Error('Google sign-in could not start');

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') throw new Error('Sign-in cancelled');

    // Supabase returns the session in the redirect fragment.
    const params = new URLSearchParams(result.url.split('#')[1] ?? '');
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    if (!accessToken || !refreshToken) throw new Error('No session returned');

    const session = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (session.error) throw session.error;

    const user = this.toUser(session.data.user);
    if (!user) throw new Error('Sign-in failed');
    return user;
  }

  async requestEmailCode(email: string): Promise<void> {
    const client = supabase();
    if (!client) throw new Error('No backend configured');
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    });
    if (error) throw error;
  }

  async verifyEmailCode(email: string, code: string): Promise<AuthUser> {
    const client = supabase();
    if (!client) throw new Error('No backend configured');

    const { data, error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) throw error;

    const user = this.toUser(data.user);
    if (!user) throw new Error('That code didn’t work');
    return user;
  }

  async accessToken(): Promise<string | null> {
    const client = supabase();
    if (!client) return null;
    const { data } = await client.auth.getSession();
    return data.session?.access_token ?? null;
  }

  onAuthChange(listener: (user: AuthUser | null) => void): () => void {
    const client = supabase();
    if (!client) return () => {};
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      listener(this.toUser(session?.user ?? null));
    });
    return () => data.subscription.unsubscribe();
  }
}

function randomNonce(length = 32): string {
  const bytes = Crypto.getRandomBytes(length);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
