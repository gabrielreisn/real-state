import type { BlockStyleProps } from 'sanity';

/** How the "Destaque" paragraph looks inside the editor: larger, like on the page. */
export const LeadStyle = (props: BlockStyleProps) => <span style={{ fontSize: '1.2em', fontWeight: 500, lineHeight: 1.45 }}>{props.children}</span>;
