import React from 'react';
import { Menu, MenuButton } from '@headlessui/react';
import { Room } from 'livekit-client';

import WebcamMenuItems from './items';
import { ArrowUp } from '../../../../assets/Icons/ArrowUp';

interface IWebcamMenuProps {
  currentRoom: Room;
  isHybrid: boolean;
  toggleWebcam: () => void;
  isLocked?: boolean;
}

const WebcamMenu = ({ currentRoom, isHybrid, toggleWebcam, isLocked }: IWebcamMenuProps) => {
  return (
    <div className="menu relative h-full flex items-center">
      <Menu as="div" className="h-full flex items-center">
        {({ open }) => (
          <>
            <MenuButton
              aria-label="Webcam options"
              disabled={isLocked}
              className={`w-4 sm:w-5 h-full flex items-center justify-center rounded-e-lg cursor-pointer transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 focus-ring text-Gray-600 dark:text-gray-300 hover:bg-Gray-200 dark:hover:bg-white/15 ${open ? 'bg-Gray-200 dark:bg-white/15' : ''}`}
            >
              <ArrowUp />
            </MenuButton>

            <WebcamMenuItems
              currentRoom={currentRoom}
              isHybrid={isHybrid}
              toggleWebcam={toggleWebcam}
              isLocked={isLocked}
            />
          </>
        )}
      </Menu>
    </div>
  );
};

export default WebcamMenu;
