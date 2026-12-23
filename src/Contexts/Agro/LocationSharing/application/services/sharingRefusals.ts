import {
  DomainConflictException,
  DomainNotFoundException
} from '../../../../shared/domain/errors/index.js';
import { MAX_EDITORS_PER_LOCATION } from '../../domain/sharingLimits.js';

export const alreadyEditor = (): DomainConflictException =>
  new DomainConflictException('This person already edits the location', {
    conflictType: 'alreadyEditor'
  });

export const invitationNotFound = (): DomainNotFoundException =>
  new DomainNotFoundException('LocationInvitation not found');

export const invitedEmailNotFound = (): DomainNotFoundException =>
  new DomainNotFoundException('InvitedEmail not found');

export const editorNotFound = (): DomainNotFoundException =>
  new DomainNotFoundException('LocationEditor not found');

export const ensureRoomForEditor = (editorCount: number): void => {
  if (editorCount >= MAX_EDITORS_PER_LOCATION) {
    throw new DomainConflictException(
      `A location cannot have more than ${MAX_EDITORS_PER_LOCATION} editors`,
      { conflictType: 'editorLimitReached' }
    );
  }
};
