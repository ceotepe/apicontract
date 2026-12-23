/** Mini moteur de composants pour les cas de test : même forme d'appel que le JSX compilé. */
export const jsx = (type, props) => (typeof type === "function" ? type({ ...type.defaultProps, ...Object.fromEntries(Object.entries(props).filter(([k, v]) => v !== undefined || !(k in (type.defaultProps ?? {})))) }) : props.children);
