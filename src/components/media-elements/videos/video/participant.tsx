import React from 'react';

import RaisedHand from './raisedHand';
import { useTranslation } from 'react-i18next';

export interface IParticipantProps {
  userId: string;
  name: string;
  isLocal: boolean;
}

const Participant = ({ userId, name, isLocal }: IParticipantProps) => {
  const { t } = useTranslation();

  return (
    <div className="name absolute bottom-2.5 start-2.5 max-w-[calc(100%-20px)] px-2.5 py-1 rounded-md bg-black/55 backdrop-blur-xs text-xs font-medium text-white z-10 flex items-center gap-1.5">
      <span className="truncate">
        {name} {isLocal && t('left-panel.me')}
      </span>
      <RaisedHand userId={userId} />
    </div>
  );
};

export default Participant;
