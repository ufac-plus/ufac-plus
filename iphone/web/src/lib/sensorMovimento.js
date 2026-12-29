// Licença do sensor de movimento, que a capivara usa para notar o celular sacudido.
// O iPhone esquece a resposta quando o app fecha, e cada pedido depois disso abre a pergunta de novo.
// Por isso ninguém pede sozinho: só o botão "Sacudir o celular", nas Configurações.
let resposta = ''; // 'granted', 'denied' ou '' (ainda não perguntado desde que o app abriu)

/** Só o iPhone e o iPad pedem licença; nos outros aparelhos o sensor já vem liberado. */
export const precisaDeLicenca = () => typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function';

export const licencaDoSensor = () => resposta;

/** Abre a pergunta do iPhone. Chamar direto no toque, sem nada assíncrono antes. */
export async function pedirLicenca() {
  try {
    resposta = await DeviceMotionEvent.requestPermission();
  } catch { /* fora de um toque: fica como estava e dá para tentar de novo */ }
  return resposta;
}
