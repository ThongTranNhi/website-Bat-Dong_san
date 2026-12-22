import { Module } from '@nestjs/common';
import { APP_CONFIG } from '../../config/app-config.token.js';
import type { AppConfig } from '../../config/env.js';
import { GeocodingController } from './geocoding/geocoding.controller.js';
import { Geocoder, UnavailableGeocoder } from './geocoding/geocoder.js';
import { NominatimGeocoder } from './geocoding/nominatim-geocoder.js';
import { ListingMediaService } from './media/listing-media.service.js';
import { LocalMediaStorage } from './media/local-media-storage.js';
import {
  MemberListingMediaController,
  PublicMediaController,
} from './media/media.controller.js';
import { MediaRepository } from './media/media.repository.js';
import {
  MediaStorage,
  UnavailableMediaStorage,
} from './media/media-storage.js';
import { PrismaMediaRepository } from './media/prisma-media.repository.js';
import { SupabaseMediaStorage } from './media/supabase-media-storage.js';
import { IdentityModule } from '../identity/index.js';
import { CategoriesController } from './categories/categories.controller.js';
import { CategoriesRepository } from './categories/categories.repository.js';
import { PrismaCategoriesRepository } from './categories/prisma-categories.repository.js';
import { AdminListingsController } from './listings/admin-listings.controller.js';
import { AdminListingsQuery } from './listings/admin-listings.query.js';
import { ListingsRepository } from './listings/listings.repository.js';
import { PrismaAdminListingsQuery } from './listings/prisma-admin-listings.query.js';
import { MemberListingsController } from './listings/member-listings.controller.js';
import { MemberListingsService } from './listings/member-listings.service.js';
import { PrismaListingsRepository } from './listings/prisma-listings.repository.js';
import { PrismaPublicListingsQuery } from './listings/prisma-public-listings.query.js';
import { PublicListingsController } from './listings/public-listings.controller.js';
import { PublicListingsQuery } from './listings/public-listings.query.js';
import { PublicListingsService } from './listings/public-listings.service.js';
import { LocationsController } from './locations/locations.controller.js';
import { LocationsRepository } from './locations/locations.repository.js';
import { PrismaLocationsRepository } from './locations/prisma-locations.repository.js';
import { ModerationController } from './moderation/moderation.controller.js';
import { ModerationRepository } from './moderation/moderation.repository.js';
import { ModerationService } from './moderation/moderation.service.js';
import { PrismaModerationRepository } from './moderation/prisma-moderation.repository.js';
import { PrismaProjectsQuery } from './projects/prisma-projects.query.js';
import { ProjectsController } from './projects/projects.controller.js';
import { ProjectsQuery } from './projects/projects.query.js';
import { PrismaShowcasesQuery } from './showcases/prisma-showcases.query.js';
import { ShowcasesController } from './showcases/showcases.controller.js';
import { ShowcasesQuery } from './showcases/showcases.query.js';
import { DistrictListingsController } from './district-pages/district-listings.controller.js';
import { DistrictListingsQuery } from './district-pages/district-listings.query.js';
import { PrismaDistrictListingsQuery } from './district-pages/prisma-district-listings.query.js';

/**
 * Bounded context Real Estate: địa giới, loại bất động sản, dự án, property, tin đăng, revision, kiểm duyệt.
 * Chỉ dùng API công khai của Identity (decorator, Clock, UserDirectory).
 */
@Module({
  imports: [IdentityModule],
  controllers: [
    AdminListingsController,
    CategoriesController,
    LocationsController,
    PublicListingsController,
    ProjectsController,
    ShowcasesController,
    DistrictListingsController,
    MemberListingsController,
    MemberListingMediaController,
    PublicMediaController,
    GeocodingController,
    ModerationController,
  ],
  providers: [
    { provide: CategoriesRepository, useClass: PrismaCategoriesRepository },
    { provide: LocationsRepository, useClass: PrismaLocationsRepository },
    { provide: ListingsRepository, useClass: PrismaListingsRepository },
    { provide: PublicListingsQuery, useClass: PrismaPublicListingsQuery },
    { provide: ModerationRepository, useClass: PrismaModerationRepository },
    { provide: AdminListingsQuery, useClass: PrismaAdminListingsQuery },
    { provide: ProjectsQuery, useClass: PrismaProjectsQuery },
    { provide: ShowcasesQuery, useClass: PrismaShowcasesQuery },
    {
      provide: DistrictListingsQuery,
      useClass: PrismaDistrictListingsQuery,
    },
    { provide: MediaRepository, useClass: PrismaMediaRepository },
    {
      // supabase: bucket riêng tư; local: thư mục trên máy (cấm ở production); none: tắt tải ảnh.
      provide: MediaStorage,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): MediaStorage => {
        const { driver, supabase, localDir } = config.media;
        if (driver === 'supabase' && supabase)
          return new SupabaseMediaStorage(supabase);
        if (driver === 'local')
          return new LocalMediaStorage(localDir, config.auth.jwt.secret);
        return new UnavailableMediaStorage();
      },
    },
    {
      provide: Geocoder,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): Geocoder =>
        config.geocoding.provider === 'nominatim'
          ? new NominatimGeocoder(config.geocoding)
          : new UnavailableGeocoder(),
    },
    ListingMediaService,
    MemberListingsService,
    PublicListingsService,
    ModerationService,
  ],
})
export class RealEstateModule {}
