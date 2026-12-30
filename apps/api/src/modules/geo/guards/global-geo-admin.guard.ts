import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../../../common/types/authenticated-request.type';

@Injectable()
export class GlobalGeoAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (user?.role !== 'SUPER_ADMIN' || user.tenantId !== null) {
      throw new ForbiddenException('Se requiere Superadministrador global');
    }
    return true;
  }
}
