import React from 'react';
import { Menu, MenuButton } from '@headlessui/react';
import { Room } from 'livekit-client';

import MicMenuItems from './items';
import { ArrowUp } from '../../../../assets/Icons/ArrowUp';

interface IMicMenuProps {
  currentRoom: Room;
  isActiveMicrophone: any;
  isMicMuted: any;
  hybrid?: boolean;
  isLocked?: boolean;
}

const MicMenu = ({
  currentRoom,
  isActiveMicrophone,
  isMicMuted,
  hybrid,
  isLocked,
}: IMicMenuProps) => {
  return (
    <div className="menu relative h-full flex items-center">
      <Menu as="div" className="h-full flex items-center">
        {({ open }) => (
          <>
            <MenuButton
              aria-label="Microphone options"
              disabled={isLocked}
              className={`w-4 sm:w-5 h-full flex items-center justify-center rounded-e-lg cursor-pointer transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 focus-ring text-Gray-600 dark:text-gray-300 hover:bg-Gray-200 dark:hover:bg-white/15 ${isMicMuted && isActiveMicrophone ? 'text-Red-400!' : ''} ${open ? 'bg-Gray-200 dark:bg-white/15' : ''}`}
            >
              <ArrowUp />
            </MenuButton>

            <MicMenuItems currentRoom={currentRoom} hybrid={hybrid} isLocked={isLocked} />
          </>
        )}
      </Menu>
    </div>
  );
};

export default MicMenu;
