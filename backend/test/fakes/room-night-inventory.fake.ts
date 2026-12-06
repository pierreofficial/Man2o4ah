import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { addDays } from '../../src/common/dates/date-only.js';
import { ErrorCode } from '../../src/common/errors/error-codes.js';
import type {
  HotelTransactionOptions,
  RoomDateRange,
  RoomNightView,
  RoomView,
} from '../../src/modules/hotels/hotels.types.js';
import type { RoomNightInventory } from '../../src/modules/hotels/room-night-inventory.js';
import { normalizeInventoryId } from '../../src/modules/hotels/inventory-ids.js';
import {
  assertDateRange,
  assertStayDates,
  normalizeAvailability,
} from '../../src/modules/hotels/room-date-ranges.js';
import type { FakeHotelsService } from './hotels.fake.js';
import type { PublicApi } from './public-api.js';

/**
 * Atomic within this in-memory dataset; does not emulate MongoDB transactions.
 * Options may be omitted for fixture setup; the production inventory requires an active transaction.
 * Identifier validation and canonicalization match the production inventory.
 */
export class FakeRoomNightInventory implements PublicApi<RoomNightInventory> {
  constructor(private readonly hotels: FakeHotelsService) {}

  async reserve(
    hotelId: string,
    roomIds: string[],
    checkIn: Date,
    checkOut: Date,
    reservationId: string,
    options?: HotelTransactionOptions,
  ): Promise<void> {
    void options;
    hotelId = normalizeInventoryId(hotelId);
    reservationId = normalizeInventoryId(reservationId);
    roomIds = roomIds.map(normalizeInventoryId);
    assertStayDates(checkIn, checkOut);
    if (roomIds.length === 0 || new Set(roomIds).size !== roomIds.length) {
      throw new BadRequestException({
        code: ErrorCode.ValidationFailed,
        message: 'Select at least one room, without duplicates',
      });
    }
    const hotel = this.hotels.data.hotels.find((item) => item.id === hotelId);
    const freeRooms = this.hotels.availableRooms(hotelId, checkIn, checkOut);
    if (
      !hotel?.isActive ||
      roomIds.some((id) => !freeRooms.some((room) => room.id === id))
    ) {
      throw new ConflictException({
        code: ErrorCode.RoomsUnavailable,
        message: 'One or more rooms are unavailable',
      });
    }
    for (const room of freeRooms.filter((item) => roomIds.includes(item.id))) {
      room.hasEverBeenReserved = true;
      for (let date = checkIn; date < checkOut; date = addDays(date, 1)) {
        this.hotels.data.roomNights.push({
          roomId: room.id,
          hotelId,
          date: new Date(date),
          kind: 'reservation',
          reservationId,
        });
      }
    }
  }

  async release(
    reservationId: string,
    options?: HotelTransactionOptions,
  ): Promise<void> {
    void options;
    reservationId = normalizeInventoryId(reservationId);
    this.removeNights(
      (night) =>
        night.kind === 'reservation' && night.reservationId === reservationId,
    );
  }

  async block(
    roomId: string,
    fromDate: Date,
    toDate: Date,
    options?: HotelTransactionOptions,
  ): Promise<string> {
    void options;
    roomId = normalizeInventoryId(roomId);
    assertDateRange(fromDate, toDate);
    const room = this.requireRoom(roomId);
    const occupied = this.hotels.data.roomNights
      .filter(
        (night) =>
          night.roomId === roomId &&
          night.date >= fromDate &&
          night.date <= toDate,
      )
      .sort((a, b) => a.date.getTime() - b.date.getTime())[0];
    if (occupied) {
      throw new ConflictException({
        code: ErrorCode.OverlapsReservationOrBlock,
        message: 'The range overlaps a reservation or block',
        details: this.conflictDetails(occupied),
      });
    }
    const blockId = new Types.ObjectId().toHexString();
    for (let date = fromDate; date <= toDate; date = addDays(date, 1)) {
      this.hotels.data.roomNights.push({
        roomId,
        hotelId: room.hotelId,
        date: new Date(date),
        kind: 'blocked',
        blockId,
      });
    }
    return blockId;
  }

  async unblock(
    blockId: string,
    options?: HotelTransactionOptions,
  ): Promise<void> {
    void options;
    blockId = normalizeInventoryId(blockId);
    this.removeNights(
      (night) => night.kind === 'blocked' && night.blockId === blockId,
    );
  }

  async setAvailability(
    roomId: string,
    ranges: RoomDateRange[],
    options?: HotelTransactionOptions,
  ): Promise<void> {
    void options;
    roomId = normalizeInventoryId(roomId);
    const normalized = normalizeAvailability(ranges);
    const room = this.requireRoom(roomId);
    const excluded = this.futureReservations(roomId).find(
      (night) =>
        !normalized.some(
          (range) => range.fromDate <= night.date && range.toDate >= night.date,
        ),
    );
    if (excluded) {
      throw new ConflictException({
        code: ErrorCode.AvailabilityHasReservations,
        message: 'Availability cannot exclude reserved nights',
        details: this.conflictDetails(excluded),
      });
    }
    room.availability = normalized;
  }

  async deactivate(
    roomId: string,
    options?: HotelTransactionOptions,
  ): Promise<void> {
    void options;
    roomId = normalizeInventoryId(roomId);
    const room = this.requireRoom(roomId);
    this.assertNoFutureReservations(roomId);
    room.isActive = false;
  }

  async delete(
    roomId: string,
    options?: HotelTransactionOptions,
  ): Promise<void> {
    void options;
    roomId = normalizeInventoryId(roomId);
    const room = this.requireRoom(roomId);
    this.assertNoFutureReservations(roomId);
    if (room.hasEverBeenReserved) {
      throw new ConflictException({
        code: ErrorCode.RoomWasReserved,
        message: 'A previously reserved room cannot be deleted',
      });
    }
    const rooms = this.hotels.data.rooms;
    rooms.splice(rooms.indexOf(room), 1);
    this.removeNights((night) => night.roomId === roomId);
  }

  private requireRoom(roomId: string): RoomView {
    const room = this.hotels.data.rooms.find((item) => item.id === roomId);
    if (!room) {
      throw new NotFoundException({
        code: ErrorCode.NotFound,
        message: 'Room not found',
      });
    }
    return room;
  }

  private futureReservations(roomId: string): RoomNightView[] {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    return this.hotels.data.roomNights
      .filter(
        (night) =>
          night.roomId === roomId &&
          night.kind === 'reservation' &&
          night.date >= today,
      )
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  private assertNoFutureReservations(roomId: string): void {
    const reserved = this.futureReservations(roomId)[0];
    if (reserved) {
      throw new ConflictException({
        code: ErrorCode.RoomHasReservations,
        message: 'Room has reserved nights from today onward',
        details: this.conflictDetails(reserved),
      });
    }
  }

  private conflictDetails(night: RoomNightView) {
    return [
      {
        field: night.kind === 'reservation' ? 'reservationId' : 'blockId',
        message: `${night.kind === 'reservation' ? night.reservationId : night.blockId} on ${night.date.toISOString().slice(0, 10)}`,
      },
    ];
  }

  private removeNights(predicate: (night: RoomNightView) => boolean): void {
    const nights = this.hotels.data.roomNights;
    for (let index = nights.length - 1; index >= 0; index--) {
      if (predicate(nights[index])) nights.splice(index, 1);
    }
  }
}
