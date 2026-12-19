import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import { RoleName } from "../generated/prisma/enums";
import { PUBLIC_ROUTE, REQUIRED_ROLES } from "./auth.constants";
import type { AuthenticatedRequest, AuthenticatedUser } from "./auth.types";

export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const Roles = (...roles: RoleName[]) => SetMetadata(REQUIRED_ROLES, roles);
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);

