import React from 'react';
import useLogo from '../../helpers/hooks/useLogo';

const HeaderLogo = () => {
  const logo = useLogo();
  return (
    <div className="cursor-pointer h-[22px] sm:h-[26px] md:h-[30px] w-auto max-w-[78px] sm:max-w-[96px] md:max-w-[120px] flex items-center shrink-0 overflow-hidden">
      <img
        className="max-h-full max-w-full object-contain ltr:object-left rtl:object-right cursor-default"
        src={logo}
        alt="logo"
      />
    </div>
  );
};

export default HeaderLogo;
