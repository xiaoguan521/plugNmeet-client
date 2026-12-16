import React from 'react';

import UserAvatar from '../../../helpers/ui/userAvatar';
import { IVisibleParticipantInfo } from '../../../store/slices/interfaces/participant';

interface IAvatarProps {
  participant: IVisibleParticipantInfo;
}
const Avatar = ({ participant }: IAvatarProps) => {
  return (
    <UserAvatar
      src={participant.profilePic}
      name={participant.name}
      seed={participant.userId}
      className="thumb h-7 3xl:h-9 w-7 3xl:w-9 rounded-lg 3xl:rounded-xl text-xs 3xl:text-base"
      fallbackBgClassName="bg-primary-color"
    />
  );
};

export default React.memo(Avatar);
