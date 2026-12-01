import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
  Query,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { SessionUser } from '../auth/session-user';
import { AdminProductsQueryDto } from './dto/admin-products-query.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

// Rutas del panel de admin (incluyen el costo): solo personal con sesión.
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPERADMIN')
@Controller('admin/products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  create(@CurrentUser() actor: SessionUser, @Body() dto: CreateProductDto) {
    return this.productsService.create(actor, dto);
  }

  @Get()
  findAll(@Query() query: AdminProductsQueryDto) {
    return this.productsService.findAll(query);
  }

  // Las 4 cifras de Inventario. Va antes de ':id' para que 'summary' no se lea como id
  @Get('summary')
  summary() {
    return this.productsService.summary();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.productsService.findOne(id);
  }

  @Patch(':id')
  update(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(actor, id, dto);
  }

  // Solo si nunca tuvo movimientos; si tuvo, hay que archivarlo
  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser() actor: SessionUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.productsService.remove(actor, id);
  }
}
