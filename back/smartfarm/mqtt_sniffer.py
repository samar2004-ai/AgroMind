import paho.mqtt.client as mqtt
import time

def on_message(client, userdata, message):
    print(f"Received topic: {message.topic}")
    print(f"Payload: {message.payload.decode()}")

client = mqtt.Client()
client.on_message = on_message

print("Connecting to broker...")
client.connect("localhost", 1883, 60)
client.subscribe("smartfarm/#")

print("Listening for 10 seconds...")
client.loop_start()
time.sleep(10)
client.loop_stop()
print("Finished listening.")
