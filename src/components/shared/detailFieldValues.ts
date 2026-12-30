export type DetailFieldItem = {
  label: string;
  value?: string | number | false | null | React.ReactElement;
  href?: string;
};

export const hasValue = ({ value }: DetailFieldItem) =>
  value !== undefined && value !== null && value !== '' && value !== false;
