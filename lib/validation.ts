import { z } from "zod";
import { Request, Response, RequestHandler } from "express";
import { getAuth } from "@clerk/express";

type JSON =
  | { [key: string]: JSON | undefined }
  | string
  | number
  | boolean
  | null
  | JSON[];

export class ApiError extends Error {
  status: number;
  body: JSON;

  constructor(status: number, body: JSON) {
    super(`${status} error`);
    this.status = status;
    this.body = body;
  }
}

type SignedInAuth = {
  sessionId: string;
  userId: string;
  orgId: string | undefined;
};

export function withValidation<
  Ret extends JSON | undefined,
  Body extends z.ZodTypeAny
>(
  schema: Body,
  handler: (body: z.infer<Body>, req: Request, auth: SignedInAuth) => Promise<Ret>
): RequestHandler;
export function withValidation<Ret extends JSON | undefined>(
  handler: (req: Request, auth: SignedInAuth) => Promise<Ret>
): RequestHandler;
export function withValidation<
  Ret extends JSON | undefined,
  Body extends z.ZodTypeAny
>(
  schemaOrHandler:
    | Body
    | ((req: Request, auth: SignedInAuth) => Promise<Ret>),
  maybeHandler?: (body: z.infer<Body>, req: Request, auth: SignedInAuth) => Promise<Ret>
) {
  return async (req: Request, res: Response) => {
    try {
      const auth = getAuth(req);
      if (!auth.userId || !auth.sessionId) {
        res.status(401).json({ message: "Unauthorized" });
        return;
      }

      // Clerk's current SDK exposes authentication via getAuth(req), not
      // the old request.auth object. Pass only verified session identity to handlers.
      const signedInAuth: SignedInAuth = {
        userId: auth.userId,
        sessionId: auth.sessionId,
        orgId: auth.orgId ?? undefined,
      };
      let ret: Ret;
      if (maybeHandler) {
        const schema = schemaOrHandler as Body;
        const body = schema.parse(req.body) as z.infer<Body>;
        ret = await maybeHandler(body, req, signedInAuth);
      } else {
        const handler = schemaOrHandler as (
          req: Request,
          auth: SignedInAuth
        ) => Promise<Ret>;
        ret = await handler(req, signedInAuth);
      }

      if (ret !== undefined) {
        res.json(ret);
      } else {
        res.status(204).end();
      }
    } catch (error) {
      console.error(error);

      if (error instanceof z.ZodError) {
        res.status(400).json({ issues: error.issues });
      } else if (error instanceof ApiError) {
        res.status(error.status).json(error.body);
      } else {
        res.status(500).json({ message: String(error) });
      }
    }
  };
}
