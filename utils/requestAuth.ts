import { getHeaderValue } from "./platformAdapters";

export const BACKUPS_AUTH_HEADER_NAME = "X-Datocms-Backups-Auth";
export const BACKUPS_SHARED_SECRET_ENV_VAR = "DATOCMS_BACKUPS_SHARED_SECRET";
export const CRON_SECRET_ENV_VAR = "CRON_SECRET";
export const DEFAULT_BACKUPS_SHARED_SECRET = "superSecretToken";
const AUTHORIZATION_HEADER_NAME = "Authorization";

type AuthHeaderMap = Record<string, unknown> | Headers | undefined;

type AuthFailure = {
  statusCode: 401 | 500;
  code:
    | "UNAUTHORIZED"
    | "MISSING_SHARED_SECRET_CONFIG"
    | "MISSING_CRON_SECRET_CONFIG";
  message: string;
};

export type AuthValidationResult =
  | {
      ok: true;
    }
  | {
      ok: false;
      failure: AuthFailure;
    };

const toHeaderString = (value: unknown): string | undefined => {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    const firstString = value.find((entry) => typeof entry === "string");
    return typeof firstString === "string" ? firstString : undefined;
  }

  return undefined;
};

const getHeaderString = (
  headers: AuthHeaderMap,
  headerName: string,
): string | undefined => {
  if (!headers) {
    return undefined;
  }

  if (typeof Headers !== "undefined" && headers instanceof Headers) {
    const value = headers.get(headerName);
    return value ?? undefined;
  }

  const loweredHeaders = Object.entries(headers).reduce(
    (accumulator, [name, value]) => {
      accumulator[name] = toHeaderString(value);
      return accumulator;
    },
    {} as Record<string, string | undefined>,
  );

  return getHeaderValue(loweredHeaders, headerName);
};

export const getAuthHeaderValue = (headers: AuthHeaderMap): string | undefined =>
  getHeaderString(headers, BACKUPS_AUTH_HEADER_NAME);

const resolveCronSecret = (): string | undefined => {
  if (typeof process === "undefined" || !process.env) {
    return undefined;
  }

  const fromEnv = process.env[CRON_SECRET_ENV_VAR];
  return typeof fromEnv === "string" && fromEnv.trim()
    ? fromEnv.trim()
    : undefined;
};

export const resolveBackupsSharedSecret = (sharedSecret?: string): string | undefined => {
  if (typeof sharedSecret === "string" && sharedSecret.trim()) {
    return sharedSecret.trim();
  }

  if (typeof process === "undefined" || !process.env) {
    return DEFAULT_BACKUPS_SHARED_SECRET;
  }

  const fromEnv = process.env[BACKUPS_SHARED_SECRET_ENV_VAR];
  if (typeof fromEnv === "string" && fromEnv.trim()) {
    return fromEnv.trim();
  }

  const cronSecret = resolveCronSecret();
  if (cronSecret) {
    return cronSecret;
  }

  return DEFAULT_BACKUPS_SHARED_SECRET;
};

export const validateVercelCronSecret = ({
  headers,
}: {
  headers: AuthHeaderMap;
}): AuthValidationResult => {
  const cronSecret = resolveCronSecret();
  if (!cronSecret) {
    return {
      ok: false,
      failure: {
        statusCode: 500,
        code: "MISSING_CRON_SECRET_CONFIG",
        message: "Server is missing CRON_SECRET configuration.",
      },
    };
  }

  const authorization = getHeaderString(headers, AUTHORIZATION_HEADER_NAME);
  if (authorization !== `Bearer ${cronSecret}`) {
    return {
      ok: false,
      failure: {
        statusCode: 401,
        code: "UNAUTHORIZED",
        message: "Missing or invalid cron Authorization header.",
      },
    };
  }

  return {
    ok: true,
  };
};

export const validateBackupsSharedSecret = ({
  headers,
  sharedSecret,
}: {
  headers: AuthHeaderMap;
  sharedSecret?: string;
}): AuthValidationResult => {
  const resolvedSecret = resolveBackupsSharedSecret(sharedSecret);
  if (!resolvedSecret) {
    return {
      ok: false,
      failure: {
        statusCode: 500,
        code: "MISSING_SHARED_SECRET_CONFIG",
        message:
          "Server is missing DATOCMS_BACKUPS_SHARED_SECRET configuration.",
      },
    };
  }

  const incomingSecret = getAuthHeaderValue(headers);
  if (incomingSecret !== resolvedSecret) {
    return {
      ok: false,
      failure: {
        statusCode: 401,
        code: "UNAUTHORIZED",
        message:
          "Missing or invalid X-Datocms-Backups-Auth header.",
      },
    };
  }

  return {
    ok: true,
  };
};
