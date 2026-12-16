import React from 'react';

import { useAppSelector } from '../../../../store';
import {
  participantsSelector,
  selectParticipantAvatar,
} from '../../../../store/slices/participantSlice';
import UserAvatar from '../../../../helpers/ui/userAvatar';

interface IAvatarProps {
  userId: string;
  name: string;
}

const Avatar = ({ userId, name }: IAvatarProps) => {
  const avatarSrc = useAppSelector((state) => {
    const participant = participantsSelector.selectById(state, userId);
    return selectParticipantAvatar(
      state,
      userId,
      participant?.metadata?.exUserId,
      participant?.metadata?.profilePic,
    );
  });

  return (
    <UserAvatar
      src={avatarSrc}
      name={name}
      seed={userId || name}
      className="thumb h-7 3xl:h-9 w-7 3xl:w-9 rounded-lg 3xl:rounded-xl text-xs 3xl:text-base"
      fallbackBgClassName="bg-[#069]"
    />
  );
};

export default Avatar;
