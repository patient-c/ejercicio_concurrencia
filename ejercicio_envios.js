const BD_TARIFA = { ASU: 5000, CDE: 9000, ENC: 8000, VHA: 4000, PJC: 12000 }

const procesoPrincipal = async (envios,opciones = {}) => {
  const concurrencia = opciones.concurrencia ?? 3
  const maximoIntentos = opciones.maximoIntentos ?? 2

  const resultados = await procesoConcurrencia (envios,concurrencia, (envio) => procesarEnvio(envio,maximoIntentos))
  return resultados
}

const procesoConcurrencia = async (envios,concurrencia,worker) => {
  let siguienteIndex = 0
  const resultados = new Array(envios.length)
  const maxConcurrencia = Math.min(concurrencia,envios.length)

  const runner = async () => {
    while(true) {
      const i = siguienteIndex++
      if(i >= envios.length) return
      resultados[i] = await worker(envios[i],i)
    }
  }

  await Promise.all(Array.from({length: maxConcurrencia},runner))

  let totalTipos = {}

  let totalGlobal = 0

  let fallidos = 0

  for(const n of resultados){
    if(n.failed) {
      fallidos++
      continue
    }
    totalTipos[n.tipo] = (totalTipos[n.tipo] ?? 0) + n.total
    totalGlobal += n.total
  }


  return {
    resultados,
    totalTipos,
    totalGlobal,
    fallidos
  }

}

const procesarEnvio = async (envio,maximoIntentos) => {

    try {
      const tarifa = await verificarTarifaConIntentos(envio,maximoIntentos)
      const {subtotal,descuento,impuesto,total} = calcularEnvio(envio,tarifa)
      return {
        id: envio.id,
        tipo: envio.tipo,
        peso: envio.pesoKg,
        destino: envio.destino,
        tarifa,
        subtotal,
        descuento,
        impuesto,
        total,
        failed: false,
        error: null
      }
    } catch (error) {
      return {
        id: envio.id,
        tipo: envio.tipo,
        peso: envio.pesoKg,
        destino: envio.destino,
        tarifa: 0,
        subtotal: 0,
        descuento: 0,
        impuesto: 0,
        total: 0,
        failed: true,
        error: error && error.message ? error.message: String(error)
      }
    }

}

const calcularEnvio = (envio,tarifa) => {
  let descuento = 0
  const subtotal = Math.round(tarifa * envio.pesoKg)
  if(envio.tipo == "estandar" && envio.pesoKg >= 5) descuento = Math.round(subtotal * 0.08)
  else if(envio.tipo == "fragil") descuento = Math.round(subtotal * 0.03)
  const totalDescontado = subtotal - descuento
  const impuesto = Math.round(totalDescontado * 0.1)
  const total = Math.round(totalDescontado + impuesto)

  return {
    subtotal,
    descuento,
    impuesto,
    total
  }
}

const verificarTarifaConIntentos = async (envio,maximoIntentos) => {

  let intentos = 0
  if(envio.destino == "VHA") intentos = 2
  else if(envio.destino == "PJC") throw new Error("NetworkError")
  
  while(true){
    try {
      return await buscarTarifa(envio.destino)
    } catch (error) {
      const network = (error && error.message == "NetworkError")
      if(!network || intentos >= maximoIntentos) throw new Error("NotFound")
      intentos++
    }
  }
}

const buscarTarifa = async (destino) => {
  if(Math.random() <= 0.25) throw new Error("NetworkError")
  const tarifa = BD_TARIFA[destino]
  if(tarifa == null) throw new Error("Not Found")
  return tarifa
}

(async() => {
  const envios = [
    { id: 1, tipo: 'estandar', pesoKg: 6,  destino: 'CDE' },
    { id: 2, tipo: 'express',  pesoKg: 2,  destino: 'ASU' },
    { id: 3, tipo: 'fragil',   pesoKg: 4,  destino: 'ENC' },
    { id: 4, tipo: 'estandar', pesoKg: 3,  destino: 'ASU' },
    { id: 5, tipo: 'express',  pesoKg: 1,  destino: 'XYZ' },
    { id: 6, tipo: 'fragil',   pesoKg: 10, destino: 'VHA' },
    { id: 7, tipo: 'estandar', pesoKg: 5,  destino: 'PJC' },
    { id: 8, tipo: 'express',  pesoKg: 7,  destino: 'CDE' }
  ]

  const sumario = await procesoPrincipal(envios,{concurrencia: 3,maximoIntentos:5})
  console.log(JSON.stringify(sumario,null,2));
})()