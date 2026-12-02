import { DOCUMENT, inject } from '@angular/core';
import { Injectable } from '@angular/core';
import type { FirebaseOptions } from 'firebase/app';
import type { Auth } from 'firebase/auth';

const REQUIRED_KEYS = ['apiKey', 'authDomain', 'projectId', 'appId'] as const;

@Injectable({ providedIn: 'root' })
export class FirebaseAuthService {
    private doc = inject(DOCUMENT);
    private authPromise: Promise<Auth> | null = null;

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

    async iniciarConGoogle(): Promise<void> {
        const auth = await this.auth();
        const { GoogleAuthProvider, signInWithRedirect } = await import('firebase/auth');
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        await signInWithRedirect(auth, provider);
    }

    async resultadoGoogle(): Promise<string | null> {
        if (!this.firebaseConfigured) return null;
        const auth = await this.auth();
        const { getRedirectResult } = await import('firebase/auth');
        const result = await getRedirectResult(auth);
        return result ? result.user.getIdToken() : null;
    }

    async salirFirebase(): Promise<void> {
        if (!this.authPromise) return;
        const auth = await this.authPromise;
        const { signOut } = await import('firebase/auth');
        await signOut(auth);
    }
}
