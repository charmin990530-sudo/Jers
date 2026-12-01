import { DOCUMENT, inject } from '@angular/core';
import { Injectable } from '@angular/core';
import type { FirebaseOptions } from 'firebase/app';
import type { Auth, ConfirmationResult, RecaptchaVerifier } from 'firebase/auth';

const REQUIRED_KEYS = ['apiKey', 'authDomain', 'projectId', 'appId'] as const;

@Injectable({ providedIn: 'root' })
export class FirebaseAuthService {
    private doc = inject(DOCUMENT);
    private authPromise: Promise<Auth> | null = null;
    private recaptcha: RecaptchaVerifier | null = null;
    private confirmationResult: ConfirmationResult | null = null;

    readonly firebaseConfigured = this.leerConfiguracion() !== null;

    private leerConfiguracion(): FirebaseOptions | null {
        try {
            const w = this.doc.defaultView as (Window & { FIREBASE_CONFIG?: FirebaseOptions | string }) | null;
            const meta = this.doc.querySelector('meta[name="firebase-config"]') as HTMLMetaElement | null;
            const raw = meta?.content || w?.FIREBASE_CONFIG;
            if (!raw) return null;
            const config = typeof raw === 'string' ? JSON.parse(raw) as FirebaseOptions : raw;
            const rec = config as Record<string, unknown>;
            if (REQUIRED_KEYS.some(key => !rec[key] || typeof rec[key] !== 'string')) return null;
            return config;
        } catch {
            return null;
        }
    }

    private async auth(): Promise<Auth> {
        if (!this.authPromise) {
            this.authPromise = (async () => {
                const config = this.leerConfiguracion();
                if (!config) throw new Error('Firebase no está configurado.');
                const { initializeApp, getApps, getApp } = await import('firebase/app');
                const { getAuth } = await import('firebase/auth');
                const name = 'by-jers';
                const app = getApps().some(a => a.name === name) ? getApp(name) : initializeApp(config, name);
                return getAuth(app);
            })();
        }
        return this.authPromise;
    }

    async iniciarConGoogle(): Promise<string> {
        const auth = await this.auth();
        const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        const result = await signInWithPopup(auth, provider);
        return result.user.getIdToken();
    }

    async enviarCodigoSms(telefonoE164: string, containerId: string): Promise<void> {
        const auth = await this.auth();
        const { RecaptchaVerifier, signInWithPhoneNumber } = await import('firebase/auth');
        this.limpiarRecaptcha();
        const verifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
        this.recaptcha = verifier;
        try {
            this.confirmationResult = await signInWithPhoneNumber(auth, telefonoE164, verifier);
        } catch (error) {
            this.limpiarRecaptcha();
            throw error;
        }
    }

    async confirmarCodigoSms(codigo: string): Promise<string> {
        if (!this.confirmationResult) throw new Error('Primero envía el código por SMS.');
        const credential = await this.confirmationResult.confirm(codigo.trim());
        return credential.user.getIdToken();
    }

    async salirFirebase(): Promise<void> {
        if (!this.authPromise) return;
        const auth = await this.authPromise;
        const { signOut } = await import('firebase/auth');
        await signOut(auth);
    }

    limpiarRecaptcha(): void {
        this.recaptcha?.clear();
        this.recaptcha = null;
        this.confirmationResult = null;
    }
}
