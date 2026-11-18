// Chapitre 4 — closures & fuite mémoire (lien avec l'Observer du ch. 3)
// Fichier de lecture / exercice : ne s'exécute pas tel quel
// (mqtt, wss, loadHistorySync et enrich sont supposés exister).

// ─────────────────────────────────────────────────────────────
// Contexte
// ─────────────────────────────────────────────────────────────
// Un serveur WebSocket relaie les mesures MQTT à chaque client connecté.
// Pour chaque connexion, on charge l'historique de l'utilisateur (~5 Mo).

const mqttClient = mqtt.connect('mqtt://broker')   // créé UNE fois, vit toute la vie du serveur

// ─────────────────────────────────────────────────────────────
// ❌ Version avec fuite
// ─────────────────────────────────────────────────────────────
wss.on('connection', (socket) => {                 // appelé 1 fois par client, puis SE TERMINE
  const history = loadHistorySync(socket.userId)   // ~5 Mo, variable locale de cet appel

  mqttClient.on('message', (topic, payload) => {   // ← listener anonyme enregistré sur mqttClient
    socket.send(enrich(payload, history))          //   il capture history ET socket
  })

  // Rien ne retire le listener quand le client part.
})

// Chaîne de rétention après la déconnexion du client :
//
//   mqttClient (vit toujours)
//     └─ retient son listener (topic, payload) => {...}
//          └─ qui capture history (5 Mo) + socket (fermé)
//
// → 1000 connexions dans la journée = 1000 listeners = ~5 Go
// → socket.send() appelé sur des sockets fermés
// → Node : "MaxListenersExceededWarning: Possible EventEmitter memory leak detected"

// ─────────────────────────────────────────────────────────────
// ✍️ À toi : version corrigée
// ─────────────────────────────────────────────────────────────
// Objectif : retirer le listener MQTT quand le socket se ferme.
//   - le socket émet 'close' à la déconnexion
//   - mqttClient.off('message', fn) retire un listener
//   - off() doit recevoir LA MÊME fonction que celle passée à on()
//
// Question : qu'est-ce que ça t'oblige à changer dans la façon
// dont la fonction (topic, payload) => { ... } est écrite ?

// Ta correction (ws → socket corrigé) :
wss.on('connection', (socket) => {
  const history = loadHistorySync(socket.userId)

  function handleMessage(topic, payload) {
    socket.send(enrich(payload, history))
  }

  mqttClient.on('message', handleMessage)

  socket.on('close', () => {
    mqttClient.off('message', handleMessage)
  })
})

// ─────────────────────────────────────────────────────────────
// 📌 Sortir le handler du listener 'connection' : la fabrique (factory)
// ─────────────────────────────────────────────────────────────
// ❌ Ajouter des params ne marche pas : c'est mqttClient qui appelle
//    handleMessage, avec SA signature (topic, payload, packet).
//    → socket = packet MQTT, history = undefined
//    → TypeError: socket.send is not a function
//
// ✅ Une fonction qui FABRIQUE le handler : on lui donne socket et history,
//    elle retourne une fonction (topic, payload) qui les capture (closure).
//    3 connexions = 3 handlers distincts → off() retire le bon.
//    (Pattern Factory : ch. 7, p. 254)

function createMessageHandler(socket, history) {
  return (topic, payload) => {
    socket.send(enrich(payload, history))
  }
}

wss.on('connection', (socket) => {
  const history = loadHistorySync(socket.userId)
  const handleMessage = createMessageHandler(socket, history)

  mqttClient.on('message', handleMessage)
  socket.on('close', () => {
    mqttClient.off('message', handleMessage)
  })
})
