// Compartilhar o MaisUfac com a folha de compartilhamento do iPhone. Só o link público do site:
// nenhum dado da pessoa vai junto.
import { avisar } from '../ui/componentes.js';

export const TEXTO_COMPARTILHAR = 'MaisUfac: Portal do Aluno e RU da Ufac num app só. Instale pelo site:';

export async function compartilharApp(url, nav = navigator) {
  if (typeof nav.share === 'function') {
    try {
      await nav.share({ title: 'MaisUfac', text: TEXTO_COMPARTILHAR, url });
      return 'compartilhado';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado'; // fechou a folha: nada a dizer
    }
  }
  try {
    await nav.clipboard.writeText(`${TEXTO_COMPARTILHAR} ${url}`);
    avisar('Link do MaisUfac copiado', { ok: true });
    return 'copiado';
  } catch {
    avisar(`Compartilhe: ${url}`);
    return 'mostrado';
  }
}
