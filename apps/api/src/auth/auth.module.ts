import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SESSION_HOURS } from './session-cookie';

@Module({
  imports: [
    // global: los guards de otros módulos pueden verificar el token
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Sin JWT_SECRET la API no arranca (getOrThrow)
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: `${SESSION_HOURS}h` },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService],
  // El registro de clientes (al pedir un servicio) también abre sesión
  exports: [AuthService],
})
export class AuthModule {}
