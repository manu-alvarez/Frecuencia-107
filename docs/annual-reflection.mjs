import {kinInfo,kinNumber,localISO} from './core.mjs?v=1.4.0';
import {personalYear} from './galaxy-core.mjs?v=1.4.0';

const SEAL_THEMES=Object.freeze([
 'Nutrir lo que necesita atención y construir una base que puedas sostener.',
 'Comunicar con claridad, escuchar de verdad y dar voz a ideas, límites y necesidades.',
 'Escuchar sueños e intuiciones como imágenes para reflexionar, sin convertirlas en certezas.',
 'Cultivar una posibilidad mediante pequeños pasos, sin acelerar su proceso.',
 'Reconocer tus necesidades corporales y respetar tus ritmos cotidianos.',
 'Aceptar transiciones y despedidas, sin negar lo que han significado.',
 'Transformar lo aprendido en acciones concretas, cuidado y creación.',
 'Crear belleza y armonía con los recursos que tienes a tu alcance.',
 'Reconocer emociones y permitir que encuentren una expresión respetuosa.',
 'Cuidar vínculos importantes y cultivar reciprocidad.',
 'Recuperar curiosidad, juego y apertura a nuevas maneras de hacer las cosas.',
 'Elegir de acuerdo con tus valores y asumir decisiones propias.',
 'Explorar territorios o ideas nuevos sin perder tu centro.',
 'Practicar la presencia y dar espacio a lo que no puedes controlar.',
 'Observar desde una perspectiva más amplia antes de elegir.',
 'Hacer preguntas honestas y revisar las propias certezas.',
 'Orientar tus decisiones a partir de hechos y de lo que puedes hacer aquí.',
 'Distinguir hechos, expectativas e interpretaciones para encontrar claridad.',
 'Dar forma a los cambios mediante acciones que estén a tu alcance.',
 'Reconocer lo valioso y compartir aprendizajes con sencillez.'
]);
const TONE_THEMES=Object.freeze([
 'Propósito: escoge una intención central que dé dirección al ciclo.',
 'Desafío: reconoce necesidades que están en tensión y busca una respuesta posible.',
 'Servicio y activación: concreta lo que sabes en un gesto útil, sin asumir más de lo que puedes sostener.',
 'Forma: traduce una intención en un plan sencillo y revisable.',
 'Poder: reconoce tus recursos y la forma responsable de utilizarlos.',
 'Equilibrio: ajusta los ritmos y responsabilidades para que sean sostenibles.',
 'Inspiración: abre espacio a ideas que merezcan ser exploradas.',
 'Integridad: revisa la coherencia entre tus valores y tus actos.',
 'Intención: vuelve a lo que deseas cultivar y distingue los pasos que dependen de ti.',
 'Manifestación: convierte una idea en algo real que pueda evaluarse.',
 'Liberación: deja de cargar lo que no necesitas sostener.',
 'Cooperación: comparte responsabilidades y reconoce cuándo pedir apoyo.',
 'Presencia: presta atención al momento y reconoce lo que has recorrido.'
]);
export function annualReading(birth,date=localISO()){
 const transit=personalYear(birth,date),natal=kinInfo(kinNumber(birth)),year=kinInfo(transit?.kin);
 if(!transit||!natal||!year)return null;
 const relationship=natal.kin===107&&year.kin===42
  ?'Tu Mano Eléctrica Azul expresa el conocimiento mediante la acción; el Viento Eléctrico Blanco aporta comunicación y escucha. Ambos comparten el tono Eléctrico: en esta lectura simbólica, tu servicio puede consistir en poner palabras a lo aprendido y convertirlas después en un gesto útil.'
  :`Tu Kin natal ${natal.kin} (${natal.name}) aporta ${natal.quality.toLocaleLowerCase('es')}; el tránsito ${year.kin} (${year.name}) propone una reflexión sobre ${year.quality.toLocaleLowerCase('es')}. ${natal.tone===year.tone?`Comparten el tono ${natal.stage}: explora cómo aplicar ese enfoque en ambos planos.`:`Puedes poner en relación ${natal.stage.toLocaleLowerCase('es')} (tono natal) con ${year.stage.toLocaleLowerCase('es')} (tono del año), sin que ello determine lo que vaya a suceder.`}`;
 const prompts=natal.kin===107&&year.kin===42
  ?['Expresa una idea o necesidad con claridad y escucha la respuesta antes de decidir.','Comparte un aprendizaje que pueda servir a otra persona, sin responsabilizarte de todo.','Elige un proyecto concreto: explica su propósito y da un paso que puedas ejecutar.']
  :[year.prompt,year.tonePrompt,`¿Qué gesto de tu ${natal.sealName} puede poner en práctica esta reflexión?`];
 const end=new Date(Date.parse(transit.next+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 return {natal,year,start:transit.start,end,next:transit.next,seal:SEAL_THEMES[year.seal-1],tone:TONE_THEMES[year.tone-1],relationship,prompts};
}
