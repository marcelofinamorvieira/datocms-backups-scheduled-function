import {
  hasScheduledBackupFailures,
  runScheduledBackups,
  type ScheduledBackupsRunResult,
} from "../../services/backupService";
import {
  validateBackupsSharedSecret,
  validateVercelCronSecret,
} from "../../utils/requestAuth";
import { createAuthenticatedJobHandler, createErrorPayload } from "./sharedJobHandler";

export const createScheduledBackupsHandler = (
  runJob: () => Promise<ScheduledBackupsRunResult> = () => runScheduledBackups(),
) => {
  return createAuthenticatedJobHandler({
    runJob,
    allowedMethods: ["GET", "POST"],
    methodNotAllowedMessage: "Only GET, POST, and OPTIONS are supported.",
    validateRequestAuth: (req) => {
      const headers = req.headers as Record<string, unknown> | undefined;
      return req.method === "GET"
        ? validateVercelCronSecret({ headers })
        : validateBackupsSharedSecret({ headers });
    },
    handleSuccess: (res, result) => {
      if (hasScheduledBackupFailures(result)) {
        res.status(500).json({
          ...createErrorPayload(
            "SCHEDULED_BACKUPS_PARTIAL_FAILURE",
            "One or more scheduled backup cadences failed.",
          ),
          result,
        });
        return;
      }

      res.status(200).json({
        ok: true,
        result,
      });
    },
  });
};

export default createScheduledBackupsHandler();
