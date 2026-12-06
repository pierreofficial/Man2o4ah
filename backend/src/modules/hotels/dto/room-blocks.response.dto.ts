import { ApiProperty } from '@nestjs/swagger';
import type { Paginated } from '../../../common/pagination/paginated.js';
import type { RoomBlockView } from '../hotels.types.js';

export class RoomBlockRangeResponseDto {
  @ApiProperty()
  blockId!: string;

  @ApiProperty({
    format: 'date',
    description: 'First blocked night, inclusive',
  })
  fromDate!: string;

  @ApiProperty({ format: 'date', description: 'Last blocked night, inclusive' })
  toDate!: string;

  static fromView(block: RoomBlockView): RoomBlockRangeResponseDto {
    return {
      blockId: block.blockId,
      fromDate: block.fromDate.toISOString().slice(0, 10),
      toDate: block.toDate.toISOString().slice(0, 10),
    };
  }
}

export class PaginatedRoomBlocksResponseDto implements Paginated<RoomBlockRangeResponseDto> {
  @ApiProperty({ type: [RoomBlockRangeResponseDto] })
  items!: RoomBlockRangeResponseDto[];
  @ApiProperty()
  page!: number;
  @ApiProperty()
  limit!: number;
  @ApiProperty()
  total!: number;
  @ApiProperty()
  totalPages!: number;
}
