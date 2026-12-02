import { Controller, Get, Param, Query } from '@nestjs/common';
import { ServicesService } from '../services/services.service';
import { StoreProductsQueryDto } from './dto/store-products-query.dto';
import { StoreService } from './store.service';

// Rutas públicas de la tienda: no requieren login y nunca exponen el costo.
@Controller('store')
export class StoreController {
  constructor(
    private readonly storeService: StoreService,
    private readonly servicesService: ServicesService,
  ) {}

  @Get('products')
  findProducts(@Query() query: StoreProductsQueryDto) {
    return this.storeService.findProducts(query);
  }

  @Get('products/:slug')
  findProduct(@Param('slug') slug: string) {
    return this.storeService.findProduct(slug);
  }

  // Catálogo de servicios que se ven en la página (/servicios y el inicio)
  @Get('services')
  findServices() {
    return this.servicesService.findVisible();
  }

  @Get('categories')
  findCategories() {
    return this.storeService.findCategories();
  }
}
