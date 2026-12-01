import { Controller, Get, Param, Query } from '@nestjs/common';
import { StoreProductsQueryDto } from './dto/store-products-query.dto';
import { StoreService } from './store.service';

// Rutas públicas de la tienda: no requieren login y nunca exponen el costo.
@Controller('store')
export class StoreController {
  constructor(private readonly storeService: StoreService) {}

  @Get('products')
  findProducts(@Query() query: StoreProductsQueryDto) {
    return this.storeService.findProducts(query);
  }

  @Get('products/:slug')
  findProduct(@Param('slug') slug: string) {
    return this.storeService.findProduct(slug);
  }

  @Get('categories')
  findCategories() {
    return this.storeService.findCategories();
  }
}
