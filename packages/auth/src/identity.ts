/**
 * External identity providers (for example a national single sign-on such as
 * Nafath, or an enterprise OIDC provider) plug in through this interface.
 */
export interface ExternalIdentity {
  provider: string;
  subject: string;
  nationalId?: string | undefined;
  name?: { ar?: string | undefined; en?: string | undefined } | undefined;
  verifiedAt: Date;
}

export interface IdentityProvider {
  id: string;
  /** Starts a login; returns where to send the user, or a challenge to show (e.g. a number to approve in an app). */
  start: (o: {
    returnTo: string;
    state: string;
  }) => Promise<{ redirectUrl?: string; challenge?: string; transactionId: string }>;
  /** Completes the login after the callback or approval. */
  complete: (o: { transactionId: string; params: Record<string, string> }) => Promise<ExternalIdentity>;
}
