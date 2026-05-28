export default function VendettaChatsWidget() {
  return (
    <iframe
      src="https://vendetta-e6192.web.app/chats"
      className="generic-iframe generic-iframe--dark"
      loading="lazy"
      allow="camera; microphone; geolocation; storage-access; clipboard-write"
      title="Vendetta — chats"
    />
  );
}
