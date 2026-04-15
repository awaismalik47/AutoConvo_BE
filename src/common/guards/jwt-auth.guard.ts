import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  /** Avoid 401 on OPTIONS when a preflight reaches route-level guards (should be rare). */
  override canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<{ method?: string }>();
    if (req.method === 'OPTIONS') {
      return true;
    }
    return super.canActivate(context);
  }
}
