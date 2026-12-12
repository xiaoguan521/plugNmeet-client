export const RotateScreenIconSVG = ({ classes = 'w-4 h-4' }: { classes?: string }) => {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={classes}
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="6.5"
        width="11"
        height="7.5"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M14.5 3.5A5.5 5.5 0 0 1 17.5 8.5M17.5 8.5L15.8 7M17.5 8.5L19 6.8"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
